// Server side: reading the work of a project, its releases, people of the pages, and the origins the tools report.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), during: null as null | (() => Promise<void>), bulk: [] as number[], cursors: [] as string[] }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => {
  const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
  return {
    default: { asUser: () => ({
      requestJira: async (url: unknown) => {
        const u = String(url);
        if (u.includes('mypermissions')) return ok({ permissions: { ADMINISTER: { havePermission: true } } });
        if (u.includes('/search/jql')) { await site.during?.(); return ok({ issues: [] }); }
        if (u.includes('/user/bulk')) { const ids = new URLSearchParams(u.split('?')[1]).getAll('accountId'); site.bulk.push(ids.length); return ok({ values: ids.map((id) => ({ accountId: id, displayName: `P ${id}`, accountType: 'atlassian' })) }); }
        if (u.includes('/versions')) return ok([{ name: '0.9', released: true, releaseDate: '2026-01-01' }, { name: '1.0', released: false, releaseDate: '2027-02-01' }, { name: 'old', archived: true }]);
        return ok({ displayName: 'Dana Lee' });
      },
      requestConfluence: async (url: unknown) => {
        const u = String(url);
        if (u.includes('/spaces?')) return ok({ results: [{ id: '5' }] });
        const cursor = new URLSearchParams(u.split('?')[1]).get('cursor');
        if (cursor) { site.cursors.push(cursor); return ok({ results: [] }); }
        return ok({ results: Array.from({ length: 25 }, (_, i) => ({ id: String(i), title: 't', authorId: `u${i * 5}`, version: { authorId: `u${i * 5 + 1}` } })).concat(Array.from({ length: 80 }, (_, i) => ({ id: `x${i}`, title: 't', authorId: `v${i}`, version: { authorId: `v${i}` } }))), _links: { next: '/wiki/api/v2/spaces/5/pages?cursor=ab%3D%3D&limit=25' } });
      },
      requestTeamworkGraph: async () => ({ ok: true, json: async () => ({ errors: [{}] }) }),
    }) },
    route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? (v[i] instanceof URLSearchParams ? String(v[i]) : encodeURIComponent(String(v[i]))) : ''), ''),
    privacy: { reportPersonalData: async () => [] },
  };
});

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); site.during = null; site.bulk.length = 0; site.cursors.length = 0; });
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;
const agent = { principal: { accountId: 'acc-1' } };

describe('reading the work of a project', () => {
  it('does not undo what a tool logged while it was reading', async () => {
    await call('loadSample');
    site.during = async () => { site.during = null; await server.logAssetOriginAction({ asset: 'art/late.png', origin: 'made-ai', tool: 't' }, agent); };
    const r = await call('readWork', { projectKey: 'ABC' });
    expect(r.record.assets.some((a: any) => a.file === 'art/late.png')).toBe(true);
  });
});

describe('the releases of a project', () => {
  it('gives their names, the ones not yet released first', async () => {
    await call('loadSample');
    expect((await call('readReleases', { projectKey: 'abc' })).releases.map((v: any) => v.name)).toEqual(['1.0', '0.9']);
    expect((await call('readReleases', { projectKey: '!' })).notice).toMatch(/project key/);
  });
});

describe('people of the pages', () => {
  it('are asked 100 at a time, and the next page mark is passed as it was meant', async () => {
    await call('loadSample');
    await call('saveSettings', { settings: { presentation: false, workSpaceKey: 'GAME' } });
    await call('readPeople');
    expect(site.cursors[0]).toBe('ab==');
    expect(site.bulk.every((n) => n <= 100)).toBe(true);
    expect(site.bulk.reduce((a, b) => a + b, 0)).toBeGreaterThan(100);
  });
});

describe('the tools say five origins and a placeholder switch', () => {
  it('in the manifest and the skill', () => {
    const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    expect(manifest).not.toMatch(/edited-ai, made-ai, placeholder, algorithm|algorithm and placeholder/);
    expect((manifest.match(/\n {8}placeholder:/g) ?? []).length).toBe(2);
    expect(readFileSync(new URL('../skills/log-where-an-asset-came-from/SKILL.md', import.meta.url), 'utf8')).not.toMatch(/six origins/);
  });
});
