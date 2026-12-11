// Server side: a new record starts clean, an older screen cannot wipe a newer save, and chat and tools count against the monthly use.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), admin: true, users: [] as { accountId: string; displayName: string; accountType: string }[] }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: async (url: unknown) => {
    const u = String(url);
    const body = u.includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: site.admin } } } : u.includes('/user/search') ? site.users : { displayName: 'Dana Lee' };
    return { ok: true, status: 200, json: async () => body };
  } }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  privacy: { reportPersonalData: async () => [] },
}));

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); site.admin = true; site.users = []; });
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } });

describe('a new record starts clean', () => {
  it('takes the game name and leaves no old suggestion or rewritten statement', async () => {
    site.store.set('mb:proposals', [{ id: 'p' }]);
    site.store.set('mb:statements', { store: 'old words' });
    const s: any = await call('startEmpty', { game: 'Lanternfall' });
    expect(s.record.game).toBe('Lanternfall');
    expect(s.proposals).toEqual([]);
    expect(s.statements).toEqual({});
    site.store.set('mb:statements', { store: 'old words' });
    expect((await call('loadSample') as any).statements).toEqual({});
  });
});

describe('an older screen cannot wipe a newer save', () => {
  it('refuses a save made from an old copy and says why', async () => {
    const s: any = await call('startEmpty', { game: 'g' });
    const first: any = await call('saveRecord', { record: { ...s.record, game: 'one' }, base: s.record.rev });
    expect(first.ok).toBe(true);
    const stale: any = await call('saveRecord', { record: { ...s.record, game: 'two' }, base: s.record.rev });
    expect(stale.conflict).toBe(true);
    expect(stale.record.game).toBe('one');
    expect(stale.notice).toMatch(/changed/i);
  });
});

describe('chat and outside tools count against the monthly use', () => {
  it('adds to the meter', async () => {
    await call('loadSample');
    const used = () => [...site.store.entries()].filter(([k]) => k.endsWith(':runs')).reduce((a, [, v]) => a + Number(v), 0);
    const before = used();
    await server.getGateAction({}, { principal: { accountId: 'acc-1' } });
    expect(used()).toBe(before + 1);
  });
});

describe('an admin picks a person by name', () => {
  it('searches the site, people only, and only for someone who may change the app', async () => {
    site.users = [{ accountId: 'u1', displayName: 'Kai North', accountType: 'atlassian' }, { accountId: 'b', displayName: 'A bot', accountType: 'app' }];
    expect(await call('findPeople', { query: 'kai' })).toEqual({ people: [{ accountId: 'u1', name: 'Kai North' }] });
    site.admin = false;
    expect((await call('findPeople', { query: 'kai' }) as any).people).toEqual([]);
  });
});

describe('one record for the site, so one page for it', () => {
  it('has no project page that would seem to hold its own record', () => {
    const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    expect(manifest).not.toContain('jira:projectPage');
  });
});
