// A look made under a Jira account: the server looks the account up and writes the name itself (blind round 16).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>() }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => {
  const answer = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
  const who = {
    requestJira: async (url: unknown) => (String(url).includes('accountId=ghost') ? { ok: false, status: 404, json: async () => ({}) } : answer(String(url).includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: true } } } : String(url).includes('accountId=acc-2') ? { displayName: 'Priya Shah', accountType: 'atlassian' } : { displayName: 'Dana Lee' })),
    requestConfluence: async () => answer({}),
    requestTeamworkGraph: async () => answer({}),
  };
  return {
    default: { asUser: () => who, asApp: () => who },
    route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
    privacy: { reportPersonalData: async () => [] },
  };
});

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); });
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;
const look = (extra: object = {}) => ({ number: 'HM-005', at: 'arrival', date: '2026-02-28', accountId: 'acc-2', ...extra });
// a loan is kept as a header and its objects in numbered pieces
const header = () => site.store.get('lh:loan:L-2026-014') as any;
const objectsOf = () => [...site.store].filter(([k]) => /^lh:loan:L-2026-014:o:\d+$/.test(k)).sort(([a], [b]) => Number(a.split(':').pop()) - Number(b.split(':').pop())).flatMap(([, v]) => v as any[]);
const handovers = (n = 'HM-005') => objectsOf().find((o: any) => o.number === n)?.handovers;

describe('a look made under a Jira account', () => {
  it('is written with the name the site holds for the account, and says it is an account', async () => {
    await call('loadSample');
    const r = await call('recordLook', look());
    expect(r.notice).toBeUndefined();
    const h = handovers();
    expect(h).toEqual([{ at: 'arrival', date: '2026-02-28', checker: 'Priya Shah', account: true }]);
    expect(header().nameIds['Priya Shah']).toBe('acc-2');
  });
  it('takes the name from the site, never from the screen', async () => {
    await call('loadSample');
    await call('recordLook', look({ name: 'Somebody Else', checker: 'Somebody Else' }));
    expect(handovers()[0].checker).toBe('Priya Shah');
  });
  it('is refused for an account the site does not know, a date out of order, and a closed loan', async () => {
    await call('loadSample');
    expect((await call('recordLook', look({ accountId: 'ghost' }))).notice).toMatch(/not found/i);
    expect((await call('recordLook', look({ date: '2026-01-01' }))).notice).toMatch(/before the check made before it left/);
    expect(handovers()).toBeUndefined();
    site.store.set('lh:loan:L-2026-014', { ...header(), status: 'closed' });
    expect((await call('recordLook', look())).notice).toMatch(/closed/);
  });
  it('cannot be made up by a screen that saves the whole loan with the flag set', async () => {
    const s = await call('loadSample');
    const loan = s.loan;
    const objects = loan.objects.map((o: any) => (o.number !== 'HM-005' ? o : { ...o, handovers: [{ at: 'arrival', date: '2026-02-28', checker: 'Priya Shah', account: true }] }));
    await call('saveLoan', { loan: { ...loan, objects }, base: loan.rev });
    expect(handovers()[0].account).toBeUndefined();
  });
});
