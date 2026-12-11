import { describe, expect, it } from 'vitest';
import { createEolClient, memoryCache, EolError, validateProduct, parseRetryAfter, type CacheStore } from '../src';
import { savedFetch, SAVED } from '../src/fixtures';
import nodeResponse from '../src/fixtures/nodejs-response-2026-12-06.json';

const T0 = new Date('2026-12-06T12:00:00Z');
const clockAt = (d: Date) => ({ t: d.getTime(), now() { return new Date(this.t); }, advanceHours(h: number) { this.t += h * 3_600_000; } });
const res = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

describe('the real response of /products/nodejs (saved 6 Dec 2026)', () => {
  it('passes the shape check and holds the Node.js 20 trap', () => {
    const p = validateProduct(nodeResponse);
    expect(p.name).toBe('nodejs');
    const r20 = p.releases.find((r) => r.name === '20')!;
    expect(r20).toMatchObject({ eolFrom: '2026-04-30', isMaintained: true });
  });
});

describe('the list reader', () => {
  it('reads a product, then serves it from the cache for a day with no second call', async () => {
    const f = savedFetch();
    const clock = clockAt(T0);
    const c = createEolClient({ fetch: f, cache: memoryCache(), now: () => clock.now() });
    const a = await c.product('nodejs');
    expect(a).toMatchObject({ from: 'live', url: 'https://endoflife.date/nodejs' });
    expect(a.data.label).toBe('Node.js');
    clock.advanceHours(23);
    const b = await c.product('nodejs');
    expect(b.from).toBe('cache');
    expect(f.calls).toHaveLength(1);
  });
  it('after a day it asks again with the saved Etag and accepts "not modified"', async () => {
    const f = savedFetch();
    const clock = clockAt(T0);
    const c = createEolClient({ fetch: f, cache: memoryCache(), now: () => clock.now() });
    await c.product('python');
    clock.advanceHours(25);
    const again = await c.product('python');
    expect(again.from).toBe('not-modified');
    expect(again.readAt).toBe(clock.now().toISOString());
    expect(f.calls).toHaveLength(2);
  });
  it('the product index is read once and carries 490 products', async () => {
    const c = createEolClient({ fetch: savedFetch(), cache: memoryCache() });
    expect((await c.products()).data).toHaveLength(SAVED.index.length);
  });
  it('429: waits as Retry-After says, then reads', async () => {
    let n = 0;
    const slept: number[] = [];
    const f = (async () => (++n === 1 ? res(429, '', { 'retry-after': '7' }) : res(200, nodeResponse, { etag: '"e"' }))) as unknown as typeof fetch;
    const c = createEolClient({ fetch: f, cache: memoryCache(), sleep: async (ms) => void slept.push(ms) });
    const r = await c.product('nodejs');
    expect(slept).toEqual([7000]);
    expect(r.from).toBe('live');
    expect(n).toBe(2);
  });
  it('429 with a wait that is too long: an error that says when to retry, or the cache with a warning', async () => {
    const f = (async () => res(429, '', { 'retry-after': '3600' })) as unknown as typeof fetch;
    const c = createEolClient({ fetch: f, cache: memoryCache(), sleep: async () => {} });
    await expect(c.product('nodejs')).rejects.toMatchObject({ kind: 'rate_limited', retryAfterSeconds: 3600 });
    const cache = memoryCache();
    await cache.set('product:nodejs', { readAt: '2026-12-01T00:00:00.000Z', body: nodeResponse });
    const c2 = createEolClient({ fetch: f, cache, now: () => T0, sleep: async () => {} });
    const r = await c2.product('nodejs');
    expect(r).toMatchObject({ from: 'cache-after-error' });
    expect(r.warning).toBe('The public list asked us to slow down. Dates shown were read on 2026-12-01.');
  });
  it('404 with a web page is "no such product", not data', async () => {
    const c = createEolClient({ fetch: savedFetch(), cache: memoryCache() });
    const e = await c.product('no-such-product').catch((x) => x as EolError);
    expect(e).toBeInstanceOf(EolError);
    expect((e as EolError).kind).toBe('not_found');
    expect((e as EolError).message).toContain('web page');
  });
  it('a list that is down: the cached copy with its read date on screen', async () => {
    const cache = memoryCache();
    const c1 = createEolClient({ fetch: savedFetch(), cache, now: () => new Date('2026-12-01T09:00:00Z') });
    await c1.product('nodejs');
    const down = (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch;
    const c2 = createEolClient({ fetch: down, cache, now: () => T0 });
    const r = await c2.product('nodejs');
    expect(r).toMatchObject({ from: 'cache-after-error', warning: 'The public list did not answer. Dates shown were read on 2026-12-01.' });
    const none = createEolClient({ fetch: down, cache: memoryCache(), now: () => T0 });
    await expect(none.product('nodejs')).rejects.toMatchObject({ kind: 'unreachable' });
  });
  it('a 500 answer falls back to the cache too', async () => {
    const cache = memoryCache();
    await cache.set('product:nodejs', { readAt: '2026-11-30T00:00:00.000Z', body: nodeResponse });
    const c = createEolClient({ fetch: (async () => res(503, 'down')) as unknown as typeof fetch, cache, now: () => T0 });
    expect((await c.product('nodejs')).warning).toContain('answered 503');
  });
  it('follows a rename and says so', async () => {
    const f = (async () => {
      const r = res(200, nodeResponse, { etag: '"e"' });
      Object.defineProperty(r, 'redirected', { value: true });
      Object.defineProperty(r, 'url', { value: 'https://endoflife.date/api/v1/products/nodejs' });
      return r;
    }) as unknown as typeof fetch;
    const c = createEolClient({ fetch: f, cache: memoryCache() });
    const r = await c.product('node-js-old');
    expect(r.renamedTo).toBe('nodejs');
    expect(r.warning).toContain('renamed');
  });
  it('fails loudly when a field we need is missing, and does not cache it', async () => {
    const broken = { result: { name: 'x', releases: [{ eolFrom: '2026-01-01' }] } };
    const cache: CacheStore = memoryCache();
    const c = createEolClient({ fetch: (async () => res(200, broken)) as unknown as typeof fetch, cache });
    await expect(c.product('x')).rejects.toMatchObject({ kind: 'bad_data' });
    expect(await cache.get('product:x')).toBeUndefined();
    expect(() => validateProduct({ result: { name: 'x' } })).toThrow(/no releases list/);
    expect(() => validateProduct({ result: { name: 'x', releases: [{ name: '1', eolFrom: 'soon' }] } })).toThrow(/not a date/);
  });
  it('accepts new fields it does not know', () => {
    const p = validateProduct({ result: { name: 'x', releases: [{ name: '1', eolFrom: '2030-01-01', brandNewField: { a: 1 } }], another: true } });
    expect(p.releases[0].eolFrom).toBe('2030-01-01');
  });
  it('an answer that is not JSON is refused', async () => {
    const c = createEolClient({ fetch: (async () => new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } })) as unknown as typeof fetch, cache: memoryCache() });
    await expect(c.product('x')).rejects.toMatchObject({ kind: 'bad_data' });
  });
  it('Retry-After as seconds or as a date', () => {
    expect(parseRetryAfter('12', T0)).toBe(12);
    expect(parseRetryAfter('Sun, 06 Dec 2026 12:01:00 GMT', T0)).toBe(60);
    expect(parseRetryAfter(null, T0)).toBeUndefined();
    expect(parseRetryAfter('soon', T0)).toBeUndefined();
  });
});
