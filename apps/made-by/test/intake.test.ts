// The address a build system calls. Off until a Jira admin turns it on; a wrong or missing key does nothing.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildSample } from '@cg/engine-made-by';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), admin: true, deleted: [] as string[] }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: async (url: unknown) => ({ ok: true, status: 200, json: async () => (String(url).includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: site.admin } } } : { displayName: 'Dana Lee' }) }) }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  privacy: { reportPersonalData: async () => [] },
  webTrigger: { getUrl: async () => 'https://example.invalid/x1/abc', deleteUrl: async (u: string) => { site.deleted.push(u); } },
}));

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); site.admin = true; site.deleted.length = 0; });
const call = (functionKey: string, payload: unknown = {}, account = 'acc-1') =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: account } }) as Promise<any>;
const files = () => buildSample().builds[1].files;
const send = (key: string | null, body: unknown, method = 'POST') =>
  server.buildIntake({ method, headers: key === null ? {} : { Authorization: [`Bearer ${key}`] }, body: typeof body === 'string' ? body : JSON.stringify(body) }) as Promise<{ outputKey: string }>;
const turnOn = async () => (await call('intake', { op: 'new' })).intakeKey as string;

describe('the build address', () => {
  it('is off at first and does nothing', async () => {
    await call('loadSample');
    expect(await send('anything', { build: '0.43', files: files() })).toEqual({ outputKey: 'refused' });
    expect((await call('getState')).intake).toMatchObject({ on: false });
  });

  it('only a Jira admin turns it on, and the key is shown once and never stored', async () => {
    await call('loadSample');
    site.admin = false;
    const no = await call('intake', { op: 'new' });
    expect(no.intakeKey).toBeUndefined();
    expect(no.notice).toBeTruthy();
    expect(no.intake).toBeNull();
    site.admin = true;
    const key = await turnOn();
    expect(key.length).toBeGreaterThanOrEqual(40);
    expect(JSON.stringify([...site.store.values()])).not.toContain(key);
    const s = await call('getState');
    expect(s.intake).toMatchObject({ on: true, url: 'https://example.invalid/x1/abc' });
    expect(s.intakeKey).toBeUndefined();
  });

  it('answers a good call with the gate, and nothing else gets in', async () => {
    await call('loadSample');
    const key = await turnOn();
    const before = (await call('getState')).record.builds.length;
    expect(await send(null, { build: '0.43', files: files() })).toEqual({ outputKey: 'refused' });
    expect(await send(`${key}x`, { build: '0.43', files: files() })).toEqual({ outputKey: 'refused' });
    expect(await send(key, { build: '0.43', files: files() }, 'GET')).toEqual({ outputKey: 'bad' });
    expect(await send(key, 'not json')).toEqual({ outputKey: 'bad' });
    expect(await send(key, { build: '0.43', files: 'x'.repeat(2_000_001) })).toEqual({ outputKey: 'bad' });
    expect((await call('getState')).record.builds).toHaveLength(before);
    expect(await send(key, { build: '0.43', files: files() })).toEqual({ outputKey: 'stop' });
    const s = await call('getState');
    expect(s.record.builds.map((b: any) => b.name)).toContain('0.43');
    expect(s.intake.calls[0]).toMatchObject({ build: '0.43', answer: 'stop', files: files().length });
  });

  it('answers CHECK with 200 unless an admin chose to fail the build on CHECK too', async () => {
    await call('startEmpty', { game: 'Tiny' });
    const key = await turnOn();
    expect(await send(key, { build: '0.1', files: ['art/a.png'] })).toEqual({ outputKey: 'amber' });
    site.admin = false;
    const no = await call('saveIntakeStrict', { on: true });
    expect(no.notice).toBeTruthy();
    expect(await send(key, { build: '0.2', files: ['art/a.png'] })).toEqual({ outputKey: 'amber' });
    site.admin = true;
    expect((await call('saveIntakeStrict', { on: true })).intakeStrict).toBe(true);
    expect(await send(key, { build: '0.3', files: ['art/a.png'] })).toEqual({ outputKey: 'checkfail' });
    expect((await call('saveIntakeStrict', { on: false })).intakeStrict).toBe(false);
    expect(await send(key, { build: '0.4', files: ['art/a.png'] })).toEqual({ outputKey: 'amber' });
  });

  it('a new key ends the old one, and off ends both', async () => {
    await call('loadSample');
    const first = await turnOn();
    const second = await turnOn();
    expect(await send(first, { build: '0.43', files: files() })).toEqual({ outputKey: 'refused' });
    expect((await send(second, { build: '0.43', files: files() })).outputKey).toBe('stop');
    await call('intake', { op: 'off' });
    expect(await send(second, { build: '0.44', files: files() })).toEqual({ outputKey: 'refused' });
    expect(site.deleted).toEqual(['https://example.invalid/x1/abc']);
  });

  it('is declared with fixed replies only, so no data leaves in an answer', () => {
    const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8').replace(/\r/g, '');
    const block = manifest.slice(manifest.indexOf('  webtrigger:'), manifest.indexOf('  rovo:agent:'));
    expect(block).toContain('type: static');
    expect(block).not.toContain('dynamic');
    for (const k of ['clear', 'amber', 'checkfail', 'stop', 'refused', 'bad', 'busy']) expect(block).toContain(`- key: ${k}`);
  });
});
