// Server side: each game has its own page space, a tool write does not wipe a change made meanwhile, and one question can cover several games.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), onRead: null as null | ((k: string) => void), graphAtOnce: 0, graphMost: 0, asked: [] as string[] }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => { const v = structuredClone(site.store.get(k)); site.onRead?.(k); return v; },
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => {
  const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
  const page = (i: number) => ({ id: String(i), title: `p${i}`, authorId: 'w1' });
  const who = {
    requestJira: async (url: unknown) => (String(url).includes('mypermissions') ? ok({ permissions: { ADMINISTER: { havePermission: true } } }) : String(url).includes('/user/bulk') ? ok({ values: [] }) : ok({ displayName: 'Dana Lee' })),
    requestConfluence: async (url: unknown) => {
      const u = String(url);
      site.asked.push(u);
      if (u.includes('/spaces?keys=')) return ok({ results: [{ id: '9' }] });
      return u.includes('cursor=') ? ok({ results: [page(30)] }) : ok({ results: Array.from({ length: 25 }, (_, i) => page(i)), _links: { next: '/wiki/api/v2/spaces/9/pages?cursor=abc&limit=25' } });
    },
    requestTeamworkGraph: async () => {
      site.graphAtOnce++; site.graphMost = Math.max(site.graphMost, site.graphAtOnce);
      await new Promise((r) => setTimeout(r, 2));
      site.graphAtOnce--;
      return ok({ data: { confluencePageContributors: { edges: [{ node: { accountId: 'w2', name: 'Writer' } }] } } });
    },
  };
  return {
    default: { asUser: () => who },
    route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
    privacy: { reportPersonalData: async () => [] },
  };
});

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); site.onRead = null; site.graphMost = 0; site.asked = []; });
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;
const owner = { principal: { accountId: 'acc-1' } };

describe('each game has its own page space', () => {
  it('reads every page of that space, several at a time', async () => {
    const one = await call('startEmpty', { game: 'One' });
    await call('saveRecord', { gameId: one.gameId, record: { ...one.record, pagesSpace: 'ONE' }, base: one.record.rev });
    const r = await call('readPeople', { gameId: one.gameId });
    expect(r.pages).toBe(26);
    expect(site.asked.some((u) => u.includes('keys=ONE'))).toBe(true);
    expect(site.graphMost).toBeGreaterThan(1);
  });
});

describe('a tool write does not wipe a change made meanwhile', () => {
  it('reads again and keeps both', async () => {
    await call('startEmpty', { game: 'g' });
    let once = true;
    // another write lands just after the tool has read the record
    site.onRead = (k) => {
      if (k !== 'rec:builds' || !once) return;
      once = false;
      const meta = site.store.get('rec:meta') as { rev: number };
      site.store.set('rec:meta', { ...meta, rev: meta.rev + 1, game: 'renamed meanwhile' });
    };
    await server.logAssetOriginAction({ asset: 'art/a.png', origin: 'handmade', tool: 't' }, owner);
    const s = await call('getState');
    expect(s.record.game).toBe('renamed meanwhile');
    expect(s.record.assets.length).toBe(1);
  });
});

describe('a question about several games', () => {
  it('is not answered "Not saved"', async () => {
    await call('startEmpty', { game: 'One' });
    await call('startEmpty', { game: 'Two' });
    const out = String(await server.releaseGateAction({}, owner));
    expect(out).toContain('Name one');
    expect(out).not.toContain('Not saved');
  });
});

describe('the signed in name', () => {
  it('is what an owner records with', async () => {
    expect((await call('startEmpty', { game: 'g' })).viewer.name).toBe('Dana Lee');
  });
});
