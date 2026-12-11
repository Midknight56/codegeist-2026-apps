// Server side.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), reads: [] as string[] }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => { site.reads.push(k); return structuredClone(site.store.get(k)); },
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: async (url: unknown) => ({ ok: true, status: 200, json: async () => (String(url).includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: true } } } : { displayName: 'Dana Lee' }) }) }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  privacy: { reportPersonalData: async () => [] },
}));

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); site.reads.length = 0; });
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;
const open = async (ref = 'L-2026-014') => (await call('getState', { ref })).loan;

describe('a site with many loans', () => {
  it('draws the board without reading the objects of every loan', async () => {
    await call('loadSample');
    for (let i = 0; i < 5; i++) await call('startEmpty', { museum: 'x' });
    site.reads.length = 0;
    const s = await call('getState', { ref: 'L-2026-014' });
    expect(s.loans).toHaveLength(6);
    expect(s.loans.find((l: any) => l.reference === 'L-2026-014')).toMatchObject({ open: 5, borrower: 'Northgate Gallery' });
    const other = site.reads.filter((k) => /^lh:loan:(?!L-2026-014).*:o:/.test(k));
    expect(other).toEqual([]);
  });
});

describe('a closed loan', () => {
  it('keeps its summary', async () => {
    await call('loadSample');
    await server.saveSummaryAction({ loan: 'L-2026-014', text: 'Two new marks.' }, { principal: { accountId: 'acc-1' } });
    const loan = await open();
    await call('saveLoan', { loan: { ...loan, status: 'closed', packetWritten: true, overrides: [{ to: 'closed', by: 'x', reason: 'agreed', on: '2026-12-08' }] }, base: loan.rev });
    const r = await call('clearSummary', { ref: 'L-2026-014' });
    expect(r.notice).toMatch(/closed/);
    expect(r.summary).toBe('Two new marks.');
  });
});

describe('a mark checked by the signed in person', () => {
  it('is tied to their account', async () => {
    await call('loadSample');
    const loan = await open();
    loan.objects[0].marks[0].checker = 'Dana Lee';
    await call('saveLoan', { loan, base: loan.rev });
    expect((site.store.get('lh:loan:L-2026-014') as any).nameIds).toEqual({ 'Dana Lee': 'acc-1' });
    expect((await open()).nameIds).toBeUndefined();
  });
});

describe('the agent', () => {
  it('has the same reads as the outside tools', () => {
    const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8').replace(/\r/g, '');
    const agent = manifest.slice(manifest.indexOf('rovo:agent'), manifest.indexOf('rovo:skill'));
    for (const a of ['loan-status', 'marks-for-object', 'return-packet']) expect(agent).toContain(`- ${a}`);
    for (const [skill, tool] of [['check-a-return', 'marks-for-object'], ['write-the-return-packet', 'return-packet']]) {
      expect(readFileSync(new URL(`../skills/${skill}/SKILL.md`, import.meta.url), 'utf8')).toContain(tool);
    }
  });
});
