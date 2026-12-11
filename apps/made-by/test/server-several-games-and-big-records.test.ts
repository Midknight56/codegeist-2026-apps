// Server side: a site holds several games, a big record is stored, and work older than the newest 500 items can be read.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), admin: true, tokens: [] as string[], issuePages: 8 }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => {
    if (new TextEncoder().encode(JSON.stringify(v)).length > 240 * 1024) throw new Error('value too large: ' + k);
    site.store.set(k, structuredClone(v));
  },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => {
  const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
  const requestJira = async (url: unknown) => {
    const u = String(url);
    if (u.includes('mypermissions')) return ok({ permissions: { ADMINISTER: { havePermission: site.admin } } });
    if (u.includes('/search/jql')) {
      const n = Number(/nextPageToken=t(\d+)/.exec(u)?.[1] ?? 0);
      site.tokens.push(`t${n}`);
      const who = { accountId: `u${n}`, displayName: `Person ${n}`, accountType: 'atlassian' };
      return ok({ issues: [{ fields: { assignee: who, resolutiondate: '2026-03-01' } }], nextPageToken: n + 1 < site.issuePages ? `t${n + 1}` : undefined });
    }
    if (u.includes('/user/bulk')) return ok({ values: [{ accountId: 'w1', displayName: 'Page Writer', accountType: 'atlassian' }] });
    return ok({ displayName: 'Dana Lee' });
  };
  const requestConfluence = async (url: unknown) => ok(String(url).includes('/pages') ? { results: [{ id: '1', title: 'Design', authorId: 'w1' }] } : { results: [{ id: '9' }] });
  const who = { requestJira, requestConfluence, requestTeamworkGraph: async () => ok({ errors: [{ message: 'no' }] }) };
  return {
    default: { asUser: () => who },
    route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
    privacy: { reportPersonalData: async () => [] },
  };
});

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); site.admin = true; site.tokens = []; site.issuePages = 8; });
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;
const names = (s: any) => s.games.map((g: any) => g.name);

describe('a site holds more than one game', () => {
  it('adds a game beside the others, and opens either', async () => {
    await call('startEmpty', { game: 'One' });
    const two = await call('startEmpty', { game: 'Two' });
    expect(names(two)).toEqual(['One', 'Two']);
    expect(two.record.game).toBe('Two');
    expect((await call('getState', { gameId: two.games[0].id })).record.game).toBe('One');
  });
  it('loads the sample beside a game of your own, and removing it leaves yours', async () => {
    await call('startEmpty', { game: 'Mine' });
    const s = await call('loadSample');
    expect(names(s).length).toBe(2);
    const after = await call('removeSample', { gameId: s.gameId });
    expect(names(after)).toEqual(['Mine']);
  });
  it('shows the one record of an older install as a game', async () => {
    const s = await call('startEmpty', { game: 'Old' });
    site.store.delete('mb:games');
    expect(names(await call('getState'))).toEqual([s.record.game]);
  });
  it('lets only an admin remove a game', async () => {
    const s = await call('startEmpty', { game: 'Gone' });
    site.store.set('mb:delegates', [{ accountId: 'acc-1', name: 'Kai' }]);
    site.admin = false;
    expect((await call('removeGame', { gameId: s.gameId })).notice).toMatch(/Only a Jira admin/);
    site.admin = true;
    expect((await call('removeGame', { gameId: s.gameId })).loaded).toBe(false);
  });
  it('keeps each game\'s record and answers a tool about the game it names', async () => {
    await call('startEmpty', { game: 'One' });
    const two = await call('startEmpty', { game: 'Two' });
    const c = { principal: { accountId: 'acc-1' } };
    await server.logAssetOriginAction({ game: 'two', asset: 'art/b.png', origin: 'handmade', tool: 'paint' }, c);
    expect((await call('getState', { gameId: two.gameId })).record.assets.length).toBe(1);
    expect((await call('getState', { gameId: two.games[0].id })).record.assets.length).toBe(0);
  });
});

describe('a big record is stored', () => {
  it('keeps 6,000 assets in values that each fit, and reads them all back', async () => {
    const s = await call('startEmpty', { game: 'Big' });
    const assets = Array.from({ length: 6000 }, (_, i) => ({ id: `A${i}`, name: `Asset ${i}`, file: `art/some/long/folder/asset_${i}.png`, kind: 'art', ships: 'ships' }));
    expect((await call('saveRecord', { gameId: s.gameId, record: { ...s.record, assets }, base: s.record.rev })).ok).toBe(true);
    expect((await call('getState', { gameId: s.gameId })).record.assets).toEqual(assets);
  });
});

describe('work older than the newest 500 items can be read', () => {
  it('goes on from where the last read stopped', async () => {
    const s = await call('startEmpty', { game: 'Long' });
    const first = await call('readWork', { gameId: s.gameId, projectKey: 'ABC' });
    expect(first.message).toContain('Press Read older work');
    expect(first.olderWork).toBe('ABC');
    const second = await call('readWork', { gameId: s.gameId, projectKey: 'ABC', older: true });
    expect(site.tokens).toEqual(['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7']);
    expect(second.olderWork).toBe(null);
    expect(second.record.people.length).toBe(8);
  });
});

describe('page writers come with their account', () => {
  it('so they can set their own credit and be erased', async () => {
    const s = await call('startEmpty', { game: 'g' });
    await call('saveSettings', { gameId: s.gameId, settings: { presentation: false, workSpaceKey: 'GAME' } });
    expect((await call('readPeople', { gameId: s.gameId })).people).toEqual([{ name: 'Page Writer', accountId: 'w1' }]);
  });
});

describe('the manifest', () => {
  const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
  it('asks for no old page permission', () => {
    expect(manifest).not.toContain('read:confluence-content.summary');
  });
  it('lets a tool name the game', () => {
    expect((manifest.match(/title: Game\b/g) ?? []).length).toBeGreaterThanOrEqual(8);
  });
});

describe('at the monthly limit the record still opens', () => {
  it('reads, and refuses only the changes', async () => {
    const s = await call('startEmpty', { game: 'g' });
    for (const k of [...site.store.keys()]) if (k.startsWith('meter:')) site.store.set(k, 1e12);
    const at = await call('getState');
    expect(at.error).toBeUndefined();
    expect(at.record.game).toBe('g');
    expect(at.notice).toMatch(/fair use/i);
    expect((await call('saveRecord', { gameId: s.gameId, record: s.record, base: s.record.rev })).notice).toMatch(/fair use/i);
  });
});
