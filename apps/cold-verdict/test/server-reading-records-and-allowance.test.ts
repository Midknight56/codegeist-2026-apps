// Server side.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildSample } from '@cg/engine-cold-verdict';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), reads: [] as string[], admin: true, posted: [] as { url: string; body: any }[], project: 'GOODS' }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => { site.reads.push(k); return structuredClone(site.store.get(k)); },
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => {
  const jira = async (url: unknown, init?: any) => {
    const u = String(url);
    if (init?.method === 'POST') site.posted.push({ url: u, body: JSON.parse(init.body) });
    const body = u.includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: site.admin } } }
      : u.includes('?fields=project') ? { key: `${site.project}-7`, fields: { project: { key: site.project, projectTypeKey: 'software' } } }
      // the viewer sees the work item and its logger file
      : u.includes('?fields=attachment') ? { fields: { attachment: [{ id: '1', filename: 'truck.csv' }, { id: '1', filename: 'truck_7.csv' }] } }
      : { displayName: 'Dana Lee' };
    // an attached file the app looks into before it says anything
    return { ok: true, status: 200, json: async () => body, text: async () => 'Date,Time,Temperature C' };
  };
  return {
    default: { asUser: () => ({ requestJira: jira }), asApp: () => ({ requestJira: jira }) },
    route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
    privacy: { reportPersonalData: async () => [] },
  };
});

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); site.reads.length = 0; site.admin = true; site.posted.length = 0; site.project = 'GOODS'; });
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;
const files = () => site.reads.filter((k) => k.startsWith('cv:file:'));
const agent = { principal: { accountId: 'acc-1' } };

describe('reading the records', () => {
  it('does not read or send the stored files once each has its short form', async () => {
    await call('loadSample');
    await call('getState');
    site.reads.length = 0;
    const s = await call('getState');
    expect(files()).toEqual([]);
    expect(s.files).toEqual({});
    expect(Object.keys(s.digests)).toHaveLength(3);
    expect(JSON.stringify(s).length).toBeLessThan(20_000);
    await server.judgeRecordAction({ ticket: 'NWD-103' }, agent);
    expect(files()).toEqual([]);
  });
  it('sends one file when a screen asks for it', async () => {
    await call('loadSample');
    expect((await call('getFile', { ticket: 'NWD-101' })).text).toContain('Cold box logger');
  });
  it('works the short form out again when the allowance changes', async () => {
    await call('loadSample');
    const s = await call('getState');
    const tighter = { ...s.profile, labelRange: { min: 2, max: 5 }, bands: s.profile.bands.map((b: any) => (b.id === 'b1' ? { ...b, lo: 5 } : b)) };
    const after = await call('saveProfile', { profile: tighter, previous: s.profile.product });
    expect(after.digests['NWD-101'].analysis.hoursByBand.b1).toBeGreaterThan(s.digests['NWD-101'].analysis.hoursByBand.b1 + 10);
  });
});

describe('record numbers', () => {
  it('two people saving the same number keep both records', async () => {
    await call('startEmpty', { company: 'x' });
    const t = { id: 'REC-101', summary: 'a', lot: 'L', fileName: 'a.csv', fingerprint: 'one', hasText: true };
    const text = 'Date,Time,Temperature C\n2026-04-01,08:00:00,5\n2026-04-01,08:30:00,5\n';
    expect((await call('saveTicket', { ticket: t, text })).id).toBe('REC-101');
    expect((await call('saveTicket', { ticket: { ...t, fingerprint: 'two', summary: 'b' }, text })).id).toBe('REC-102');
    expect((await call('getState')).tickets.map((x: any) => x.summary)).toEqual(['a', 'b']);
  });
});

describe('the allowance', () => {
  it('is checked by the server too', async () => {
    await call('startEmpty', { company: 'x' });
    const r = await call('saveProfile', { profile: { ...buildSample().profile, labelRange: { min: 9, max: 2 } } });
    expect(r.notice).toMatch(/label range/);
    expect(r.profiles).toEqual([]);
  });
});

describe('a decision', () => {
  it('keeps the moment in UTC', async () => {
    await call('loadSample');
    const r = await call('decideHold', { ticket: 'NWD-103', decision: 'reject', reason: 'r' });
    expect(r.holds[0].decidedAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d.*Z$/);
    expect(r.history[0].at).toMatch(/Z$/);
  });
});

describe('putting a ticket right', () => {
  it('can take its product away', async () => {
    await call('loadSample');
    const r = await call('editTicket', { id: 'NWD-101', product: '' });
    expect(r.tickets.find((t: any) => t.id === 'NWD-101').product).toBeUndefined();
  });
});

describe('removing the sample', () => {
  it('takes its lot number off the upload form', async () => {
    await call('loadSample');
    await call('saveTicket', { ticket: { id: 'NWD-104', summary: 'mine', lot: 'M-1', fileName: 'm.csv', fingerprint: 'm', hasText: false } });
    const r = await call('removeSample');
    expect(r.meta.lot).toBe('');
  });
});

describe('a note the agent could not save', () => {
  it('shows on the ticket with the answer the code gave', async () => {
    await call('loadSample');
    await server.saveNoteAction({ ticket: 'NWD-103', text: 'The lot may be released.' }, agent);
    const s = await call('getState');
    expect(s.refused['NWD-103'][0]).toMatchObject({ text: 'The lot may be released.' });
    expect(s.refused['NWD-103'][0].answer).toMatch(/^Not saved\./);
  });
});

describe('a logger file attached to a watched project', () => {
  const event = { eventType: 'avi:jira:created:attachment', attachment: { id: '10', issueId: '500', fileName: 'truck.csv', size: 100 } };
  it('is nothing until an admin names the project', async () => {
    await call('loadSample');
    await server.onAttachment(event);
    expect(site.posted).toHaveLength(0);
    site.admin = false;
    expect((await call('saveWatch', { projects: 'GOODS' })).notice).toMatch(/admin/i);
  });
  it('is listed in the app and said on the work item', async () => {
    await call('loadSample');
    expect((await call('saveWatch', { projects: 'goods, qa' })).watch).toEqual(['GOODS', 'QA']);
    await server.onAttachment(event);
    await server.onAttachment(event);
    const s = await call('getState');
    expect(s.arrivals).toEqual([expect.objectContaining({ issue: 'GOODS-7', name: 'truck.csv' })]);
    expect(site.posted).toHaveLength(1);
    expect(site.posted[0].url).toContain('/issue/GOODS-7/comment');
    const done = await call('saveTicket', { ticket: { id: 'NWD-104', summary: 't', lot: 'L', fileName: 'truck.csv', fingerprint: 't', hasText: false, issue: 'GOODS-7' } });
    expect(done.id).toBe('NWD-104');
    expect((await call('getState')).arrivals).toEqual([]);
  });
  it('is left alone in another project, or when it is not a logger file', async () => {
    await call('loadSample');
    await call('saveWatch', { projects: 'GOODS' });
    site.project = 'HR';
    await server.onAttachment(event);
    site.project = 'GOODS';
    await server.onAttachment({ ...event, attachment: { ...event.attachment, fileName: 'photo.png' } });
    expect(site.posted).toHaveLength(0);
  });
  it('is declared in the manifest', () => {
    const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    for (const part of ['avi:jira:created:attachment', 'index.onAttachment', 'totalHours:']) expect(manifest).toContain(part);
  });
});
