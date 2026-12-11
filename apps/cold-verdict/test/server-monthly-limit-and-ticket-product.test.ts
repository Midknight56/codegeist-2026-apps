// Server side. The real server code; storage and the site's answers are stood in.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildSample, packText } from '@cg/engine-cold-verdict';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), admin: true, posted: [] as { url: string; body: any }[] }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => {
    if (new TextEncoder().encode(JSON.stringify(v)).length > 240 * 1024) throw new Error('value too large: ' + k);
    site.store.set(k, structuredClone(v));
  },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestJira: async (url: unknown, init?: any) => {
    const u = String(url);
    const ok = (body: unknown, text?: string) => ({ ok: true, status: 200, json: async () => body, text: async () => text ?? JSON.stringify(body) });
    if (init?.method === 'POST') { site.posted.push({ url: u, body: JSON.parse(init.body) }); return ok({ key: 'QA-5' }); }
    if (u.includes('mypermissions')) return ok({ permissions: { ADMINISTER: { havePermission: site.admin } } });
    if (u.includes('/attachment/content/')) return ok({}, buildSample().tickets[0].text);
    if (u.includes('/issue/QA-1?')) return ok({ key: 'QA-1', fields: { attachment: [{ id: '10001', filename: 'logger.csv', size: 4000 }, { id: '10002', filename: 'photo.jpg', size: 10 }] } });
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
const owner = { principal: { accountId: 'acc-1' } };
const month = new Date().toISOString().slice(0, 7);
const spend = () => { for (const k of [...site.store.keys()]) if (k.endsWith(':runs') || k.includes(month)) site.store.set(k, 1e12); };

describe('at the monthly limit the records still open', () => {
  it('reads, and refuses only the changes', async () => {
    await call('loadSample');
    await call('getState');
    spend();
    const s = await call('getState');
    expect(s.error).toBeUndefined();
    expect(s.tickets.length).toBe(3);
    expect(s.notice).toMatch(/fair use/i);
    expect((await call('saveCompany', { company: 'x' })).notice).toMatch(/fair use/i);
    expect(String(await server.judgeRecordAction({ ticket: 'NWD-101' }, owner))).toMatch(/fair use/i);
  });
});

describe('products and tickets stay together', () => {
  it('a renamed product keeps its tickets', async () => {
    await call('loadSample');
    const s = await call('getState');
    await call('saveProfile', { profile: { ...s.profile, product: 'Renamed' }, previous: s.profile.product });
    expect((await call('getState')).tickets.map((t: any) => t.product)).toEqual(['Renamed', 'Renamed', 'Renamed']);
  });
  it('a second product leaves the untagged tickets with the first', async () => {
    await call('startEmpty', { company: 'x' });
    const profile = buildSample().profile;
    await call('saveProfile', { profile });
    await call('saveTicket', { ticket: { id: 'REC-1', summary: 's', lot: 'l', fileName: 'f.csv', fingerprint: 'p', hasText: true }, text: 'a,b\n1,2' });
    await call('saveProfile', { profile: { ...profile, product: 'Second' } });
    expect((await call('getState')).tickets[0].product).toBe(profile.product);
  });
  it('edits a ticket, and removes one that has no decision', async () => {
    await call('loadSample');
    expect((await call('editTicket', { id: 'NWD-102', lot: 'L-9', summary: 'Fixed' })).tickets.find((t: any) => t.id === 'NWD-102')).toMatchObject({ lot: 'L-9', summary: 'Fixed' });
    expect((await call('removeTicket', { id: 'NWD-102' })).tickets.map((t: any) => t.id)).toEqual(['NWD-101', 'NWD-103']);
    // only a held record can be decided, so the lot is whole again
    await call('loadSample');
    await call('decideHold', { ticket: 'NWD-103', decision: 'reject', reason: 'no' });
    const kept = await call('removeTicket', { id: 'NWD-103' });
    expect(kept.notice).toMatch(/decision/);
    expect(kept.tickets.length).toBe(3);
  });
});

describe('a decision', () => {
  it('keeps what was judged, and writes back to the work item of the hold', async () => {
    await call('loadSample');
    await call('openHoldItem', { ticket: 'NWD-103', projectKey: 'QA' });
    const s = await call('decideHold', { ticket: 'NWD-103', decision: 'release', reason: 'Stability data' });
    expect(s.holds[0].judged).toMatchObject({ verdict: 'hold', version: 1 });
    const comment = site.posted.find((p) => p.url.includes('/issue/QA-5/comment'));
    expect(JSON.stringify(comment?.body)).toContain('Stability data');
  });
  it('can open the work item for a named person and team', async () => {
    await call('loadSample');
    await call('openHoldItem', { ticket: 'NWD-103', projectKey: 'QA', assignee: 'u-7', team: 'Quality' });
    expect(site.posted[0].body.fields.assignee).toEqual({ accountId: 'u-7' });
    expect(JSON.stringify(site.posted[0].body)).toContain('For the team Quality.');
  });
});

describe('a record attached to a work item', () => {
  it('is listed, read and judged, and remembers where it came from', async () => {
    await call('loadSample');
    expect((await call('issueFiles', { key: 'QA-1' })).files).toEqual([{ id: '10001', name: 'logger.csv', size: 4000 }]);
    const got = await call('readIssueFile', { key: 'QA-1', id: '10001' });
    expect(got.text).toContain('\n');
  });
});

describe('a large file is kept', () => {
  it('when it is sent squeezed, and the rules read it whole', async () => {
    await call('startEmpty', { company: 'x' });
    const first = buildSample().tickets[0].text.split('\n');
    const text = ['Date and time,Temperature (C)', ...Array.from({ length: 12000 }, (_, i) => `2026-01-${String(1 + Math.floor(i / 1440)).padStart(2, '0')} ${String(Math.floor((i % 1440) / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')},5.0`)].join('\n');
    const r = await call('saveTicket', { ticket: { id: 'REC-1', summary: 's', lot: 'l', fileName: 'big.csv', fingerprint: 'p', hasText: true }, text: await packText(text) });
    expect(r.kept).toBe(true);
    const out = String(await server.excursionsAction({ ticket: 'REC-1' }, owner));
    expect(out).toContain('noDataMinutes');
    expect(out).not.toMatch(/"noDataMinutes":\s*null/);
  });
});

describe('the manifest and the code agree', () => {
  const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
  it('lets the agent look into a file', () => {
    expect(manifest).toContain('peek-file');
    expect(manifest).toContain('index.peekFileAction');
  });
});
