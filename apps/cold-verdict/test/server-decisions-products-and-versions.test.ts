// Server side.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), posted: [] as { url: string; body: any }[], closed: [] as string[] }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: async (url: unknown, init?: any) => {
    const u = String(url);
    if (init?.method === 'POST') site.posted.push({ url: u, body: JSON.parse(init.body) });
    const body = u.includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: true } } }
      : u.endsWith('/issue') ? { key: 'QA-5' }
      : u.includes('/project/') ? { issueTypes: [{ id: '1', name: 'Task' }] } : { displayName: 'Dana Lee' };
    return { ok: true, status: 200, json: async () => body };
  } }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  privacy: { reportPersonalData: async (list: { accountId: string }[]) => list.filter((x) => site.closed.includes(x.accountId)).map((x) => ({ accountId: x.accountId, status: 'closed' })) },
}));

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); site.posted.length = 0; site.closed.length = 0; });
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;
const decided = (s: any) => s.holds.filter((h: any) => h.status !== 'waiting');

describe('a decision', () => {
  it('is refused on a record that is not held', async () => {
    await call('loadSample');
    const r = await call('decideHold', { ticket: 'NWD-101', decision: 'release', reason: 'r' });
    expect(r.notice).toMatch(/not held/);
    expect(decided(r)).toHaveLength(0);
  });
  it('never releases a lot that was rejected', async () => {
    await call('loadSample');
    const base = (await call('getState')).tickets.find((t: any) => t.id === 'NWD-103');
    const text = site.store.get('cv:file:NWD-103') as string;
    await call('saveTicket', { ticket: { ...base, id: 'NWD-104', fingerprint: 'other' }, text: text.replace(/2026-03-/g, '2026-04-') });
    await call('decideHold', { ticket: 'NWD-103', decision: 'reject', reason: 'r' });
    const r = await call('decideHold', { ticket: 'NWD-104', decision: 'release', reason: 'r' });
    expect(r.notice).toMatch(/cannot be released/);
    expect(decided(r)).toHaveLength(1);
  });
});

describe('saving a product', () => {
  it('answers with the records as they are now', async () => {
    await call('loadSample');
    const s = await call('getState');
    const r = await call('saveProfile', { profile: { ...s.profile, product: 'Vial renamed' }, previous: s.profile.product });
    expect(r.tickets.every((t: any) => t.product === 'Vial renamed')).toBe(true);
  });
});

describe('earlier versions of an allowance', () => {
  it('are kept with who accepted them and when, and the name goes with a closed account', async () => {
    await call('startEmpty', { company: 'x' });
    const profile = { product: 'Vial', kind: 'fridge', labelRange: { min: 2, max: 8 }, bands: [{ id: 'b1', name: 'above 8', lo: 8, loIncl: false, hi: null, hiIncl: false, hours: 5 }], source: 'Letter 1', version: 1, acceptedBy: 'x' };
    await call('saveProfile', { profile });
    await call('saveProfile', { profile: { ...profile, version: 2, source: 'Letter 2' }, previous: 'Vial' });
    const s = await call('getState');
    expect(s.history.map((h: any) => [h.version, h.source, h.acceptedBy])).toEqual([[1, 'Letter 1', 'Dana Lee'], [2, 'Letter 2', 'Dana Lee']]);
    expect(s.history[0].on).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(JSON.stringify(s.history)).not.toContain('acc-1');
    site.closed.push('acc-1');
    await server.eraseClosedAccounts();
    expect((await call('getState')).history.map((h: any) => h.acceptedBy)).toEqual(['Former member', 'Former member']);
  });
});

describe('the record on its work item', () => {
  it('is written as a comment', async () => {
    await call('loadSample');
    await call('openHoldItem', { ticket: 'NWD-103', projectKey: 'QA' });
    const r = await call('writeRecord', { ticket: 'NWD-103' });
    expect(r.notice).toBeUndefined();
    expect(r.written).toBe('QA-5');
    const comment = site.posted.find((p) => p.url.includes('/issue/QA-5/comment'))!;
    expect(JSON.stringify(comment.body)).toContain('Cold Verdict record NWD-103.');
  });
  it('is refused when there is no work item', async () => {
    await call('loadSample');
    expect((await call('writeRecord', { ticket: 'NWD-103' })).notice).toMatch(/no work item/);
  });
});

describe('the manifest', () => {
  it('lets the agent say which number of a date is the day', () => {
    const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    expect(manifest).toMatch(/dayFirst:\s*\n\s*title:/);
  });
});
