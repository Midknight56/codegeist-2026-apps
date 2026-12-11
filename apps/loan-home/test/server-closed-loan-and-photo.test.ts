// Server side.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), admin: true, closed: [] as string[], made: [] as string[], appMay: true }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => {
    if (new TextEncoder().encode(JSON.stringify(v)).length > 240 * 1024) throw new Error('value too large: ' + k);
    site.store.set(k, structuredClone(v));
  },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({
    requestJira: async (url: unknown) => ({ ok: true, status: 200, json: async () => (String(url).includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: site.admin } } } : { displayName: 'Dana Lee' }) }),
    requestConfluence: async () => ({ ok: false, status: 404, json: async () => ({}) }),
    requestTeamworkGraph: async () => ({ ok: true, json: async () => ({ errors: [{}] }) }),
  }), asApp: () => ({
    requestJira: async (url: unknown, init?: any) => {
      if (!site.appMay) return { ok: false, status: 403, json: async () => ({}) };
      if (init?.method === 'POST') site.made.push(JSON.parse(init.body).fields.summary);
      return { ok: true, status: 200, json: async () => (String(url).includes('/project/') ? { issueTypes: [{ id: '1', name: 'Task' }] } : { key: `CON-${site.made.length}` }) };
    },
  }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  privacy: { reportPersonalData: async (list: { accountId: string }[]) => list.filter((x) => site.closed.includes(x.accountId)).map((x) => ({ accountId: x.accountId, status: 'closed' })) },
}));

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); site.admin = true; site.closed = []; site.made = []; site.appMay = true; });
const call = (functionKey: string, payload: unknown = {}, account = 'acc-1') =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: account } }) as Promise<any>;
const open = async () => (await call('getState', { ref: 'L-2026-014' })).loan;

/** the sample, closed by an admin who passed its gate */
async function closed() {
  await call('loadSample');
  const loan = await open();
  await call('saveLoan', { loan: { ...loan, status: 'closed', packetWritten: true, overrides: [{ to: 'closed', by: 'x', reason: 'Agreed with the borrower', on: '2026-12-08' }] }, base: loan.rev });
  expect((await open()).status).toBe('closed');
}

describe('a closed loan', () => {
  it('cannot be changed', async () => {
    await closed();
    const loan = await open();
    const r = await call('saveLoan', { loan: { ...loan, borrower: 'Somebody else', objects: loan.objects.slice(1) }, base: loan.rev });
    expect(r.notice).toMatch(/closed/);
    expect((await open()).borrower).toBe('Northgate Gallery');
    expect((await open()).objects).toHaveLength(12);
    const p = await call('savePicture', { ref: loan.reference, number: 'HM-001', role: 'return', id: 'up-abcdef', data: '/9j/AAAA', width: 1, height: 1, rights: true });
    expect(p.notice).toMatch(/closed/);
  });
  it('is opened again only by an admin with a written reason, and that is kept', async () => {
    await closed();
    site.admin = false;
    await call('saveDelegates', {});
    expect((await call('reopenLoan', { ref: 'L-2026-014', reason: 'x' })).notice).toMatch(/admin/i);
    site.admin = true;
    expect((await call('reopenLoan', { ref: 'L-2026-014', reason: ' ' })).notice).toMatch(/reason/);
    const r = await call('reopenLoan', { ref: 'L-2026-014', reason: 'A mark was entered on the wrong object' });
    expect(r.loan.status).toBe('returned');
    expect(r.loan.reopened).toMatchObject([{ by: 'Dana Lee', reason: 'A mark was entered on the wrong object' }]);
    site.closed = ['acc-1'];
    await server.eraseClosedAccounts();
    expect((await open()).reopened[0].by).toBe('Former member');
  });
});

describe('a large photo', () => {
  it('is sent in parts and read back whole', async () => {
    await call('loadSample');
    const data = '/9j/' + 'B'.repeat(500_000);
    const parts = [data.slice(0, 200_000), data.slice(200_000, 400_000), data.slice(400_000)];
    for (const [i, part] of parts.entries()) await call('savePicturePart', { id: 'up-large-one', index: i, data: part });
    const r = await call('savePicture', { ref: 'L-2026-014', number: 'HM-001', role: 'departure', view: 'Back', id: 'up-large-one', parts: 3, width: 2400, height: 1800, rights: true });
    expect(r.notice).toBeUndefined();
    expect((await call('getPicture', { id: 'up-large-one' })).data).toBe(data);
    expect([...site.store.keys()].filter((k) => k.startsWith('lh:up:'))).toHaveLength(0);
    await call('removeSample');
    expect([...site.store.keys()].filter((k) => k.includes('up-large-one'))).toHaveLength(0);
  });
});

describe('linked papers with no page set', () => {
  it('points at the screen that has the field', async () => {
    await call('loadSample');
    const r = await call('readLinked', { ref: 'L-2026-014' });
    expect(r.couldNotRead).toMatch(/Loan file/);
    expect(r.couldNotRead).not.toMatch(/Settings/);
  });
});

describe('dates that open their own work items', () => {
  const setUp = async () => {
    await call('loadSample');
    // the sample has come home, so a running loan with an end date in sight is made for the test
    const loan = await call('startEmpty', { museum: 'x' }).then((s: any) => s.loan);
    await call('saveLoan', { loan: { ...loan, insurance: { kind: 'insurance', ref: 'P', date: '2026-01-01', renewal: '2026-01-02' } }, base: loan.rev });
    const now = (await call('getState', { ref: loan.reference })).loan;
    await call('saveLoan', { loan: { ...now, status: 'agreed', approvedBy: 'a', approvalDate: '2026-01-01', overrides: [{ to: 'agreed', by: 'x', reason: 'test', on: '2026-01-01' }] }, base: now.rev });
    return loan.reference as string;
  };
  it('does nothing until an admin names a project', async () => {
    await setUp();
    await server.openDueDates();
    expect(site.made).toHaveLength(0);
    site.admin = false;
    expect((await call('saveReminders', { projectKey: 'CON' })).notice).toMatch(/admin/i);
  });
  it('opens one work item for each date, once', async () => {
    const ref = await setUp();
    expect((await call('saveReminders', { projectKey: 'CON' })).reminders).toMatchObject({ projectKey: 'CON' });
    await server.openDueDates();
    await server.openDueDates();
    expect(site.made).toEqual([`Insurance or indemnity renewal: loan ${ref}, 2026-01-02`]);
    expect((await call('getState')).dueItems[`${ref}|insurance-renewal|2026-01-02`]).toBe('CON-1');
  });
  it('says when it could not', async () => {
    await setUp();
    await call('saveReminders', { projectKey: 'CON' });
    site.appMay = false;
    await server.openDueDates();
    expect((await call('getState')).reminders.problem).toMatch(/CON/);
  });
});
