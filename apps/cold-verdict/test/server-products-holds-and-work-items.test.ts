// Server side. The real server code; storage and the site's answers are stood in.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { sha256Hex } from '@cg/kit';
import { buildSample } from '@cg/engine-cold-verdict';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), admin: true, posted: [] as any[] }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: async (url: unknown, init?: any) => {
    const u = String(url);
    if (init?.method === 'POST') { site.posted.push(JSON.parse(init.body)); return { ok: true, status: 201, json: async () => ({ key: 'QA-7' }) }; }
    const body = u.includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: site.admin } } }
      : u.includes('/project/search') ? { values: [{ key: 'QA', name: 'Quality' }] }
      : u.includes('/project/') ? { issueTypes: [{ id: '10', name: 'Task', subtask: false }] }
      : { displayName: 'Dana Lee' };
    return { ok: true, status: 200, json: async () => body };
  } }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  privacy: { reportPersonalData: async () => [] },
}));

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); site.admin = true; site.posted = []; });
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } });

describe('the sample is stored like a person\'s own files', () => {
  it('keeps the real fingerprint of each file, so the same file is counted once', async () => {
    const s: any = await call('loadSample');
    const first = buildSample().tickets[0];
    expect(s.tickets[0].fingerprint).toBe(await sha256Hex(new TextEncoder().encode(first.text)));
  });
  it('takes its holds, notes and suggestions with it when a person\'s own ticket stays', async () => {
    await call('loadSample');
    await call('saveTicket', { ticket: { id: 'REC-1', summary: 'mine', lot: 'M-1', fileName: 'm.csv', fingerprint: 'f', hasText: true }, text: 'Date,Temp\n2026-01-01 00:00,5\n' });
    await call('decideHold', { ticket: 'NWD-103', decision: 'reject', reason: 'r' });
    site.store.set('cv:notes', { 'NWD-101': 'n', 'REC-1': 'keep' });
    await call('removeSample');
    expect(site.store.get('cv:holds')).toEqual([]);
    expect(site.store.get('cv:notes')).toEqual({ 'REC-1': 'keep' });
  });
});

describe('several products on one site', () => {
  it('keeps each allowance, and an old single one is carried over', async () => {
    await call('startEmpty', { company: 'Coldco' });
    const p = buildSample().profile;
    await call('saveProfile', { profile: { ...p, product: 'A' } });
    const s: any = await call('saveProfile', { profile: { ...p, product: 'B' } });
    const after: any = await call('getState');
    expect(after.profiles.map((x: any) => x.product)).toEqual(['A', 'B']);
    expect(after.meta.company).toBe('Coldco');
    expect(s).toBeDefined();
    site.store.delete('cv:profiles');
    site.store.set('cv:profile', p);
    expect((await call('getState') as any).profiles.map((x: any) => x.product)).toEqual([p.product]);
  });
});

describe('a hold opens a Jira work item', () => {
  it('creates it as the person, and keeps its key on the record', async () => {
    await call('loadSample');
    const r: any = await call('openHoldItem', { ticket: 'NWD-103', projectKey: 'QA' });
    expect(site.posted[0].fields.project.key).toBe('QA');
    expect(site.posted[0].fields.summary).toContain('NWD-103');
    expect(r.holds.find((h: any) => h.ticket === 'NWD-103').workItem).toBe('QA-7');
    site.admin = false;
    expect((await call('openHoldItem', { ticket: 'NWD-103', projectKey: 'QA' }) as any).notice).toMatch(/Only/);
  });
});

describe('the manifest', () => {
  const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
  it('has no project page that would seem to hold its own records, may write work items, and takes both discard limits', () => {
    expect(manifest).not.toContain('jira:projectPage');
    expect(manifest).toContain('write:jira-work');
    expect(manifest).toContain('discardAbove:');
  });
});
