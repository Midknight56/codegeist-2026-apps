import { describe, it, expect, vi, beforeEach } from 'vitest';

// The real server code. Storage, the site's answers and Atlassian's personal data report are stood in.
const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), admin: false, closed: [] as string[], reported: [] as string[] }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: async (url: unknown) => ({ ok: true, status: 200, json: async () => (String(url).includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: site.admin } } } : { displayName: 'Dana Lee' }) }) }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  privacy: { reportPersonalData: async (list: { accountId: string }[]) => { site.reported.push(...list.map((a) => a.accountId)); return list.filter((a) => site.closed.includes(a.accountId)).map((a) => ({ accountId: a.accountId, status: 'closed' })); } },
}));

beforeEach(() => { site.store.clear(); site.admin = false; site.closed = []; site.reported = []; });

import * as server from '../server/index';

describe('the weekly step covers a waiting suggestion', () => {
  it('reports the account of who asked, and takes it off when the account closes', async () => {
    site.store.set('mb:proposals', [{ id: 'p', kind: 'origin', targetId: 'A1', targetName: 'Door', value: 'bought', by: 'u-gone', at: '2026-12-07' }]);
    site.closed = ['u-gone'];
    await server.eraseClosedAccounts();
    expect(site.reported).toContain('u-gone');
    expect(JSON.stringify(site.store.get('mb:proposals'))).not.toContain('u-gone');
    expect((site.store.get('mb:proposals') as { by: string }[])[0].by).toBe('agent');
  });
});
