// A follow up work item that is deleted, or that the signed in person cannot read, keeps the close shut and says so (blind round 16).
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
    requestJira: async (url: unknown) => (String(url).includes('/issue/') ? { ok: false, status: 404, json: async () => ({}) } : answer(String(url).includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: true } } } : String(url).includes('accountId=acc-2') ? { displayName: 'Priya Shah', accountType: 'atlassian' } : { displayName: 'Dana Lee' })),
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

describe('a follow up work item the site cannot answer for', () => {
  it('is named as one that could not be read, so the loan does not close on a guess', async () => {
    await call('loadSample');
    const r = await call('openWork', { ref: 'L-2026-014' });
    // the sample's marks name no work item yet: put one on a new mark by deciding it, then ask again
    const loan = (await call('getState')).loan;
    const objects = loan.objects.map((o: any) => (o.number !== 'HM-007' ? o : { ...o, returnCheck: { ...o.returnCheck, newMarks: o.returnCheck.newMarks.map((m: any) => ({ ...m, decision: 'happened-on-loan', workItem: 'QA-14' })) } }));
    await call('saveLoan', { loan: { ...loan, objects }, base: loan.rev });
    const after = await call('openWork', { ref: 'L-2026-014' });
    expect(r.waiting.some((w: string) => /QA-14/.test(w))).toBe(false);
    expect(after.waiting).toContain('QA-14 could not be read');
  });
});
