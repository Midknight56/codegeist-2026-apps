// Server side.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildSample } from '@cg/engine-cold-verdict';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>() }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => {
    if (new TextEncoder().encode(JSON.stringify(v)).length > 240 * 1024) throw new Error('value too large: ' + k);
    site.store.set(k, structuredClone(v));
  },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: async (url: unknown) => {
    const u = String(url);
    const body = u.includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: true } } } : u.includes('/project/search') ? { values: [{ key: 'QA', name: 'Q' }] } : { displayName: 'Dana Lee' };
    return { ok: true, status: 200, json: async () => body };
  } }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  privacy: { reportPersonalData: async () => [] },
}));

import * as server from '../server/index';

beforeEach(() => site.store.clear());
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;

describe('thousands of records', () => {
  it('are stored in pieces and read back whole', async () => {
    await call('startEmpty', { company: 'x' });
    const profile = buildSample().profile;
    await call('saveProfile', { profile });
    const long = 'A temperature record with a long summary so the list grows past one stored value. '.repeat(2);
    for (let i = 0; i < 1100; i++) await call('saveTicket', { ticket: { id: `REC-${i}`, summary: long, lot: 'L', fileName: 'f.csv', fingerprint: 'x'.repeat(64), hasText: false } });
    expect((await call('getState')).tickets.length).toBe(1100);
    expect(site.store.has('cv:tickets:1')).toBe(true);
  }, 60_000);
});

describe('a decided ticket', () => {
  it('cannot be written over', async () => {
    await call('loadSample');
    await call('decideHold', { ticket: 'NWD-103', decision: 'reject', reason: 'r' });
    const r = await call('saveTicket', { ticket: { id: 'NWD-103', summary: 'changed', lot: 'Z', fileName: 'f', fingerprint: 'p', hasText: true }, text: 'a,b\n1,2' });
    expect(r.notice).toMatch(/decision/);
    expect(r.tickets.find((t: any) => t.id === 'NWD-103').lot).toBe('L-2291');
  });
});

describe('at the monthly limit', () => {
  it('no lookup is sent to Jira, and the screen is told why', async () => {
    await call('loadSample');
    await call('getState');
    for (const k of [...site.store.keys()]) if (k.startsWith('meter:')) site.store.set(k, 1e12);
    expect(await call('getProjects')).toMatchObject({ projects: [], notice: expect.stringMatching(/fair use/i) });
  });
});

describe('the manifest', () => {
  const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
  it('puts the app on a work item and gives outside tools a way to find and look ahead', () => {
    for (const part of ['jira:issuePanel', 'list-lots', 'list-holds', 'simulate-excursion', 'index.simulateAction']) expect(manifest).toContain(part);
  });
});
