// Behaviour held here: agent proposals.
import { describe, expect, it } from 'vitest';
import {
  proposeComponent, requestException, approveException, listEnding, evaluate, makeException, confirmUpgrade, isIsoDate, matchRelease, lowestVersion, readDockerfile,
  parseComponentTable, createEolClient, memoryCache, validateProduct, summarize, type Component,
} from '../src';
import { SAVED_INDEX, savedProduct, sampleComponents, SAMPLE_AS_OF, savedFetch } from '../src/fixtures';
import nodeResponse from '../src/fixtures/nodejs-response-2026-12-06.json';

const node = savedProduct('nodejs')!;
const comp = (o: Partial<Component> = {}): Component => ({ id: 'x1', name: 'Billing', product: 'nodejs', version: '20.11.1', matters: 'normal', ...o });
const res = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

describe('the action "propose a component" refuses a version that matches no release', () => {
  const get = (slug: string) => savedProduct(slug);
  it('accepts a product and a version that match', () => {
    const r = proposeComponent({ product: 'pg', version: '13.4', name: 'Billing database' }, SAVED_INDEX, get);
    expect(r).toMatchObject({ ok: true, product: { name: 'postgresql' }, release: { name: '13' } });
  });
  it('refuses a version that matches no release, and offers the releases', () => {
    const r = proposeComponent({ product: 'pg', version: '999', name: 'x' }, SAVED_INDEX, get);
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.reason).toContain('No release of PostgreSQL matches "999"');
    expect(!r.ok && r.candidates.length).toBeGreaterThan(0);
  });
  it('refuses a product that is not in the list, with a suggestion', () => {
    const r = proposeComponent({ product: 'Nod', version: '20', name: 'x' }, SAVED_INDEX, get);
    expect(!r.ok && r.reason).toBe('No product matches "Nod". Did you mean Node.js?');
  });
  it('refuses an empty version and an empty name', () => {
    expect(proposeComponent({ product: 'node', version: '', name: 'x' }, SAVED_INDEX, get).ok).toBe(false);
    expect(proposeComponent({ product: 'node', version: '20', name: ' ' }, SAVED_INDEX, get).ok).toBe(false);
  });
  it('refuses when the release list could not be read', () => {
    const r = proposeComponent({ product: 'node', version: '20', name: 'x' }, SAVED_INDEX, () => undefined);
    expect(!r.ok && r.reason).toContain('could not be read');
  });
});

describe('"request an exception" makes a request, and the card stays red until an approver approves', () => {
  const asOf = '2026-12-15';
  it('refuses no reason and a date past the limit; makes an unapproved request otherwise', () => {
    expect(requestException({ componentId: 'x1', reason: '', decidedAt: asOf, until: '2027-02-01' })).toMatchObject({ ok: false });
    expect(requestException({ componentId: 'x1', reason: 'r', decidedAt: asOf, until: '2028-02-01' })).toMatchObject({ ok: false });
    const r = requestException({ componentId: 'x1', reason: 'Patch due in Q1', decidedAt: asOf, until: '2027-02-01' });
    expect(r).toMatchObject({ ok: true, request: { state: 'requested', reason: 'Patch due in Q1', until: '2027-02-01' } });
  });
  it('a request does not hold the card', () => {
    const r = requestException({ componentId: 'x1', reason: 'r', decidedAt: asOf, until: '2027-02-01' });
    if (!r.ok) throw new Error('request');
    const item = evaluate(comp({ request: r.request }), node, asOf);
    expect(item).toMatchObject({ display: 'red', held: null });
  });
  it('an approval by a named person turns the request into the exception that holds the card', () => {
    const r = requestException({ componentId: 'x1', reason: 'r', decidedAt: asOf, until: '2027-02-01' });
    if (!r.ok) throw new Error('request');
    expect(approveException(r.request, '', asOf)).toMatchObject({ ok: false });
    const a = approveException(r.request, 'Dana Okafor', asOf);
    expect(a.ok && a.decision).toMatchObject({ kind: 'exception', approver: 'Dana Okafor', until: '2027-02-01' });
    if (!a.ok) throw new Error('approve');
    expect(evaluate(comp({ decision: a.decision }), node, asOf).display).toBe('held');
  });
  it('an approval that comes too late for the limit is refused', () => {
    const r = requestException({ componentId: 'x1', reason: 'r', decidedAt: '2026-12-15', until: '2027-06-10' });
    if (!r.ok) throw new Error('request');
    expect(approveException(r.request, 'Dana', '2026-12-15').ok).toBe(true);
    expect(approveException(r.request, 'Dana', '2026-12-01').ok).toBe(false); // 191 days from the approval day
  });
});

describe('"list what ends" is the code\'s list', () => {
  const items = sampleComponents().map((c) => evaluate(c, savedProduct(c.product), SAMPLE_AS_OF));
  it('lists what ends in the next 90 days, soonest first, and counts what is already past', () => {
    const r = listEnding(items, 90);
    expect(r.ending).toHaveLength(9);
    expect(r.ending[0].daysLeft).toBeLessThanOrEqual(r.ending[1].daysLeft as number);
    expect(r.pastCount).toBe(14);
    expect(r.line).toBe('9 components end within 90 days. 14 are already past end of support.');
  });
  it('a longer span lists more', () => expect(listEnding(items, 180).ending.length).toBeGreaterThan(9));
  it('refuses a span that is not a positive number', () => {
    expect(() => listEnding(items, 0)).toThrow(/days/);
  });
  void summarize;
});

describe('dates are checked as dates', () => {
  it('isIsoDate accepts real days only', () => {
    expect(isIsoDate('2027-02-28')).toBe(true);
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('2027-02-30')).toBe(false);
    expect(isIsoDate('2026-99-99')).toBe(false);
    expect(isIsoDate('2026-04-30junk')).toBe(false);
    expect(isIsoDate('')).toBe(false);
  });
  it('an exception with 2027-02-30, or a missing decision day, is refused', () => {
    expect(makeException({ reason: 'r', approver: 'a', decidedAt: '2026-12-15', until: '2027-02-30' }).ok).toBe(false);
    expect(makeException({ reason: 'r', approver: 'a', decidedAt: '', until: '2027-02-01' }).ok).toBe(false);
    expect(makeException({ reason: 'r', approver: 'a', decidedAt: 'soon', until: '2099-01-01' }).ok).toBe(false);
  });
  it('an upgrade with a bad "as of" day fails closed', () => {
    expect(confirmUpgrade(node, '24', 'soon')).toMatchObject({ ok: false });
    expect(confirmUpgrade(node, '24', '2026-12-15')).toMatchObject({ ok: true });
  });
});

describe('the list reader fails loudly', () => {
  it('a release with no eolFrom key is a shape error, while eolFrom: null is allowed', () => {
    expect(() => validateProduct({ result: { name: 'x', releases: [{ name: '1' }] } })).toThrow(/eolFrom/);
    expect(validateProduct({ result: { name: 'x', releases: [{ name: '1', eolFrom: null }] } }).releases[0].eolFrom).toBeNull();
  });
  it('dates must be real days', () => {
    expect(() => validateProduct({ result: { name: 'x', releases: [{ name: '1', eolFrom: '2026-99-99' }] } })).toThrow(/not a date/);
    expect(() => validateProduct({ result: { name: 'x', releases: [{ name: '1', eolFrom: '2026-04-30junk' }] } })).toThrow(/not a date/);
  });
  it('a body that is not JSON, with a JSON content type, is a bad_data error', async () => {
    const c = createEolClient({ fetch: (async () => res(200, '{"result": {"name": ')) as unknown as typeof fetch, cache: memoryCache() });
    await expect(c.product('x')).rejects.toMatchObject({ kind: 'bad_data' });
  });
  it('the saved real answer still passes', () => expect(validateProduct(nodeResponse).name).toBe('nodejs'));
});

describe('a rename is remembered', () => {
  const renamed = () => (async () => {
    const r = res(200, nodeResponse, { etag: '"e"' });
    Object.defineProperty(r, 'redirected', { value: true });
    Object.defineProperty(r, 'url', { value: 'https://endoflife.date/api/v1/products/nodejs' });
    return r;
  }) as unknown as typeof fetch;
  it('the source link is the new name, and the next read from the cache still says so', async () => {
    const c = createEolClient({ fetch: renamed(), cache: memoryCache() });
    const a = await c.product('node-js-old');
    expect(a).toMatchObject({ renamedTo: 'nodejs', url: 'https://endoflife.date/nodejs' });
    const b = await c.product('node-js-old');
    expect(b).toMatchObject({ from: 'cache', renamedTo: 'nodejs', url: 'https://endoflife.date/nodejs' });
    expect(b.warning).toContain('renamed');
  });
  it('after a "not modified" answer it still says so', async () => {
    let n = 0;
    const f = (async (_u: unknown, init?: RequestInit) => {
      n++;
      if (n === 1) return (await renamed()('x')) as Response;
      expect((init?.headers as Record<string, string>)['If-None-Match']).toBe('"e"');
      return new Response(null, { status: 304 });
    }) as unknown as typeof fetch;
    let t = new Date('2026-12-06T00:00:00Z').getTime();
    const c = createEolClient({ fetch: f, cache: memoryCache(), now: () => new Date(t) });
    await c.product('node-js-old');
    t += 30 * 3_600_000;
    const again = await c.product('node-js-old');
    expect(again).toMatchObject({ from: 'not-modified', renamedTo: 'nodejs', url: 'https://endoflife.date/nodejs' });
  });
  void savedFetch;
});

describe('pasted tables', () => {
  it('a blank line before the header does not drop rows', () => {
    const { proposals } = parseComponentTable('\n\nComponent,Product,Version\nBilling,node,20\nSearch,postgres,13');
    expect(proposals.map((p) => [p.productText, p.version])).toEqual([['node', '20'], ['postgres', '13']]);
  });
  it('a quoted cell with a comma stays one cell', () => {
    const { proposals } = parseComponentTable('Component,Product,Version,Owner\n"Billing, EU",node,20,"Platform, core"');
    expect(proposals[0]).toMatchObject({ name: 'Billing, EU', productText: 'node', version: '20', owner: 'Platform, core' });
  });
  it('a byte order mark at the start is ignored', () => {
    expect(parseComponentTable('﻿Component,Product,Version\nBilling,node,20').proposals).toHaveLength(1);
  });
});

describe('version matching is by parts, not by letters', () => {
  it('1.28 does not match release 1.2, and 3.19.0 does not match 3.1', () => {
    expect(matchRelease(savedProduct('python')!, '3.19.0').release).toBeUndefined();
    expect(matchRelease(savedProduct('python')!, '3.1.4').release?.name).toBe('3.1');
    expect(matchRelease({ ...savedProduct('go')!, releases: [{ ...savedProduct('go')!.releases[0], name: '1.2' }] }, '1.28').release).toBeUndefined();
  });
  it('paid extended support with no extended date still uses eolFrom (Node.js 20 has none)', () => {
    expect(node.releases.find((r) => r.name === '20')!.eoesFrom).toBeNull();
    expect(evaluate(comp({ paidExtended: true }), node, '2026-12-15').lane).toBe('past');
  });
});

describe('file readers', () => {
  it('lowestVersion compares the whole version, not only the major', () => {
    expect(lowestVersion('>=3.12 || >=3.9')).toBe('3.9');
    expect(lowestVersion('^20.11.0 || ^18.17.1')).toBe('18.17.1');
    expect(lowestVersion('>=20')).toBe('20');
  });
  it('FROM node AS node is a real image, not an earlier stage', () => {
    expect(readDockerfile('FROM node AS node').map((p) => p.product)).toEqual(['nodejs']);
    expect(readDockerfile('FROM node:20 AS build\nFROM build AS final').map((p) => p.product)).toEqual(['nodejs']);
  });
});
