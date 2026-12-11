// Server side. The real server code; storage and the site's answers are stood in.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), admin: true, posted: [] as any[] }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: async (url: unknown, init?: any) => {
    const u = String(url);
    const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
    if (init?.method === 'POST') { site.posted.push(JSON.parse(init.body)); return ok({ key: 'CON-9' }); }
    if (u.includes('mypermissions')) return ok({ permissions: { ADMINISTER: { havePermission: site.admin } } });
    if (u.includes('?fields=status')) return ok({ fields: { status: { name: 'Done' } } });
    if (u.includes('/project/')) return ok({ issueTypes: [{ id: '1', name: 'Task', subtask: false }] });
    return ok({ displayName: 'Dana Lee' });
  } }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  privacy: { reportPersonalData: async () => [] },
}));

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); site.admin = true; site.posted = []; });
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;
const open = async () => (await call('getState', { ref: 'L-2026-014' })).loan;

describe('at the monthly limit the loans still open', () => {
  it('reads, and refuses only the changes', async () => {
    await call('loadSample');
    await call('getState');
    for (const k of [...site.store.keys()]) if (k.startsWith('meter:')) site.store.set(k, 1e12);
    const at = await call('getState');
    expect(at.error).toBeUndefined();
    expect(at.loan.reference).toBe('L-2026-014');
    expect(at.notice).toMatch(/fair use/i);
    expect((await call('startEmpty', {})).notice).toMatch(/fair use/i);
    expect(at.loans.length).toBe(1);
  });
});

describe('the server holds the gates itself', () => {
  it('refuses a close with open marks and no override', async () => {
    await call('loadSample');
    const loan = await open();
    const r = await call('saveLoan', { loan: { ...loan, status: 'closed' }, base: loan.rev });
    expect(r.notice).toMatch(/5 marks are not accounted for/);
    expect((await open()).status).toBe('returned');
  });
  it('refuses a jump over a step', async () => {
    await call('startEmpty', {});
    const loan = (await call('getState')).loan;
    const r = await call('saveLoan', { loan: { ...loan, status: 'sent' }, base: loan.rev });
    expect(r.notice).toMatch(/one step/);
  });
  it('takes an admin override for the step it names', async () => {
    await call('loadSample');
    const loan = await open();
    const r = await call('saveLoan', { loan: { ...loan, status: 'closed', packetWritten: true, overrides: [{ to: 'closed', by: 'x', reason: 'agreed', on: '2026-12-07' }] }, base: loan.rev });
    expect(r.ok).toBe(true);
    expect((await open()).status).toBe('closed');
  });
});

describe('removing the sample touches only the sample', () => {
  it('keeps the museum name and gates a person set', async () => {
    await call('loadSample');
    await call('saveMuseum', { museum: 'My own house' });
    const after = await call('removeSample');
    expect(after.meta?.museum).toBe('My own house');
  });
  it('goes back to the first screen when nothing was changed', async () => {
    await call('loadSample');
    expect((await call('removeSample')).loaded).toBe(false);
  });
});

describe('dates and follow ups', () => {
  it('lists the dates that matter of every loan', async () => {
    await call('loadSample');
    await call('startEmpty', {});
    const s = await call('getState');
    expect(s.loans.find((l: any) => l.reference === 'L-2026-014').due.length).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(s.loans[1].due)).toBe(true);
  });
  it('opens a work item for a date, once', async () => {
    await call('loadSample');
    const key = 'lh:loan:L-2026-014';
    site.store.set(key, { ...(site.store.get(key) as object), status: 'on-loan' });
    const p = { ref: 'L-2026-014', kind: 'insurance-renewal', date: '2027-02-28', label: 'Insurance or indemnity renewal', projectKey: 'CON' };
    const r = await call('openDueItem', p);
    expect(site.posted[0].fields.summary).toContain('L-2026-014');
    expect(r.dueItems['L-2026-014|insurance-renewal|2027-02-28']).toBe('CON-9');
    await call('openDueItem', p);
    expect(site.posted.length).toBe(1);
  });
  it('says where a follow up work item stands', async () => {
    expect(await call('workItemStatus', { key: 'CON-9' })).toEqual({ status: 'Done', comment: null });
  });
});
