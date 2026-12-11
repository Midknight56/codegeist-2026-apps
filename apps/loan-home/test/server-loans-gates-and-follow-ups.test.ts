// Server side. The real server code; storage and the site's answers are stood in.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildSample } from '@cg/engine-loan-home';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), admin: true, posted: [] as any[] }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: async (url: unknown, init?: any) => {
    const u = String(url);
    if (init?.method === 'POST') { site.posted.push(JSON.parse(init.body)); return { ok: true, status: 201, json: async () => ({ key: 'CON-3' }) }; }
    const body = u.includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: site.admin } } }
      : u.includes('/project/') ? { issueTypes: [{ id: '10', name: 'Task', subtask: false }] }
      : { displayName: 'Dana Lee' };
    return { ok: true, status: 200, json: async () => body };
  } }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  privacy: { reportPersonalData: async () => [] },
}));

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); site.admin = true; site.posted = []; });
const call = (functionKey: string, payload: unknown = {}, who = 'acc-1') =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: who } });

describe('a site holds many loans', () => {
  it('starting a loan keeps the others, and each can be opened', async () => {
    await call('startEmpty', { museum: 'Harbour' });
    await call('startEmpty', {});
    const s: any = await call('getState');
    expect(s.loans.map((l: any) => l.reference)).toEqual(['LOAN-' + new Date().getFullYear() + '-1', 'LOAN-' + new Date().getFullYear() + '-2']);
    expect((await call('getState', { ref: s.loans[1].reference }) as any).loan.reference).toBe(s.loans[1].reference);
    expect(s.meta.museum).toBe('Harbour');
  });
  it('loading and removing the sample leaves a person\'s own loan alone', async () => {
    await call('startEmpty', { museum: 'Harbour' });
    await call('loadSample');
    expect((await call('getState') as any).loans.length).toBe(2);
    await call('removeSample');
    expect((await call('getState') as any).loans.map((l: any) => l.reference)).toEqual([`LOAN-${new Date().getFullYear()}-1`]);
  });
  it('carries over the single loan of an older install', async () => {
    const loan = buildSample().loan;
    site.store.set('lh:meta', { museum: 'H', conservators: [] });
    site.store.set('lh:loan', loan);
    const s: any = await call('getState');
    expect(s.loan.reference).toBe(loan.reference);
    expect(s.loans.length).toBe(1);
  });
  it('saves a change to the loan it belongs to', async () => {
    await call('loadSample');
    await call('startEmpty', {});
    const s: any = await call('getState', { ref: 'L-2026-014' });
    await call('saveLoan', { loan: { ...s.loan, borrower: 'Changed' }, base: s.loan.rev });
    const all: any = await call('getState', { ref: 'L-2026-014' });
    expect(all.loan.borrower).toBe('Changed');
    expect(all.loans.length).toBe(2);
  });
});

describe('only an admin passes a gate, and the name is the account\'s', () => {
  const override = { to: 'closed', by: 'Head of collections', reason: 'Agreed by phone', on: '2026-12-07' };
  const tryIt = async () => {
    const s: any = await call('getState', { ref: 'L-2026-014' });
    return call('saveLoan', { loan: { ...s.loan, status: 'closed', overrides: [override] }, base: s.loan.rev }) as Promise<any>;
  };
  it('refuses it from a named person who is not an admin, and leaves the loan open', async () => {
    await call('loadSample');
    site.store.set('lh:delegates', [{ accountId: 'acc-2', name: 'Kai' }]);
    site.admin = false;
    const s: any = await call('getState', { ref: 'L-2026-014' }, 'acc-2');
    const r: any = await call('saveLoan', { loan: { ...s.loan, status: 'closed', overrides: [override] }, base: s.loan.rev }, 'acc-2');
    expect(r.notice).toMatch(/Only a Jira admin/);
    expect(r.loan.status).toBe('returned');
  });
  it('stamps the admin\'s own name on it', async () => {
    await call('loadSample');
    await tryIt();
    expect((await call('getState', { ref: 'L-2026-014' }) as any).loan.overrides[0].by).toBe('Dana Lee');
  });
  it('lets only an admin switch a gate off', async () => {
    await call('loadSample');
    site.store.set('lh:delegates', [{ accountId: 'acc-2', name: 'Kai' }]);
    site.admin = false;
    const r: any = await call('saveConfig', { config: { off: ['closed'], custom: [], overriders: [], leadDays: 60 } }, 'acc-2');
    expect(r.notice).toMatch(/Only a Jira admin/);
  });
});

describe('a follow up opens a Jira work item', () => {
  it('creates it and keeps its key on the mark', async () => {
    await call('loadSample');
    const s: any = await call('getState', { ref: 'L-2026-014' });
    const loan = s.loan;
    loan.objects.find((o: any) => o.number === 'HM-007').returnCheck.newMarks[0].decision = 'ask-conservator';
    await call('saveLoan', { loan, base: loan.rev });
    const r: any = await call('openFollowUp', { ref: 'L-2026-014', number: 'HM-007', markId: 'HM-007-n1', projectKey: 'CON' });
    expect(site.posted[0].fields.summary).toBe('Conservator to look: HM-007 on loan L-2026-014');
    expect(r.loan.objects.find((o: any) => o.number === 'HM-007').returnCheck.newMarks[0].workItem).toBe('CON-3');
  });
});

describe('the manifest', () => {
  const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
  it('has no project page that would seem to hold its own loans, and may write work items', () => {
    expect(manifest).not.toContain('jira:projectPage');
    expect(manifest).toContain('write:jira-work');
  });
});

describe('a loan can be removed', () => {
  it('removes the sample of an older install, which never wrote down its number', async () => {
    await call('loadSample');
    site.store.delete('lh:sampleRef');
    const r: any = await call('removeSample');
    expect(r.message).toMatch(/^Removed 1 loan/);
    expect((await call('getState') as any).loans).toEqual([]);
  });
  it('lets an admin remove one loan, and no one else', async () => {
    await call('startEmpty', { museum: 'H' });
    await call('startEmpty', {});
    const [first, second] = (await call('getState') as any).loans.map((l: any) => l.reference);
    site.store.set('lh:delegates', [{ accountId: 'acc-2', name: 'Kai' }]);
    site.admin = false;
    expect((await call('removeLoan', { ref: first }, 'acc-2') as any).notice).toMatch(/Only a Jira admin/);
    site.admin = true;
    expect((await call('removeLoan', { ref: first }) as any).loans.map((l: any) => l.reference)).toEqual([second]);
  });
});
