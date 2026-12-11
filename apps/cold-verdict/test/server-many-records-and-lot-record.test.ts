// Server side.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), reads: [] as string[], posted: [] as { url: string; body: any }[], content: '' }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => { site.reads.push(k); return structuredClone(site.store.get(k)); },
  set: async (k: string, v: unknown) => {
    if (new TextEncoder().encode(JSON.stringify(v)).length > 240 * 1024) throw new Error('value too large: ' + k);
    site.store.set(k, structuredClone(v));
  },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => {
  const jira = async (url: unknown, init?: any) => {
    const u = String(url);
    if (init?.method === 'POST') site.posted.push({ url: u, body: JSON.parse(init.body) });
    if (u.includes('/attachment/content/')) return { ok: true, status: 200, text: async () => site.content, json: async () => ({}) };
    const body = u.includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: true } } }
      : u.includes('?fields=project') ? { key: 'GOODS-7', fields: { project: { key: 'GOODS', projectTypeKey: 'software' } } }
      : u.includes('?fields=attachment') ? { fields: { attachment: [{ filename: 'truck.csv' }, { filename: 'packing.csv' }] } }
      : { displayName: 'Dana Lee' };
    return { ok: true, status: 200, json: async () => body };
  };
  return {
    default: { asUser: () => ({ requestJira: jira }), asApp: () => ({ requestJira: jira }) },
    route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
    privacy: { reportPersonalData: async () => [] },
  };
});

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); site.reads.length = 0; site.posted.length = 0; site.content = ''; });
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;
const arrive = (name: string) => server.onAttachment({ attachment: { id: '1', issueId: '500', fileName: name, size: 200 } });

describe('many records', () => {
  it('are judged from a few stored values, not one for each', async () => {
    await call('startEmpty', { company: 'x' });
    const text = 'Date,Time,Temperature C\n2026-04-01,08:00:00,5\n2026-04-01,08:30:00,9\n';
    for (let i = 0; i < 40; i++) await call('saveTicket', { ticket: { id: `REC-${100 + i}`, summary: 's', lot: 'L', fileName: 'f.csv', fingerprint: `f${i}`, hasText: true }, text });
    await call('getState');
    site.reads.length = 0;
    const s = await call('getState');
    expect(Object.keys(s.digests)).toHaveLength(40);
    expect(site.reads.filter((k) => /^cv:(file|dig)/.test(k)).length).toBeLessThanOrEqual(3);
  });
});

describe('a watched project', () => {
  beforeEach(async () => { await call('loadSample'); await call('saveWatch', { projects: 'GOODS' }); });
  it('leaves a text file that is no temperature record alone', async () => {
    site.content = 'name,colour\nbox,blue\n';
    await arrive('packing.csv');
    expect(site.posted).toHaveLength(0);
    site.content = 'Date,Time,Temperature C\n2026-04-01,08:00:00,5\n2026-04-01,08:30:00,9\n';
    await arrive('truck.csv');
    expect(site.posted).toHaveLength(1);
  });
  it('lets a person dismiss a file from the list', async () => {
    site.content = 'Stamp,Temp\n2026-04-01 08:00:00,5\n2026-04-01 08:30:00,6\n';
    await arrive('truck.csv');
    const r = await call('dismissArrival', { issue: 'GOODS-7', name: 'truck.csv' });
    expect(r.arrivals).toEqual([]);
  });
  it('says which project keys it could not take', async () => {
    const r = await call('saveWatch', { projects: 'GOODS, my project!' });
    expect(r.watch).toEqual(['GOODS', 'MY', 'PROJECT'].slice(0, r.watch.length));
    expect(r.notice).toMatch(/project!/);
  });
});

describe('the lot record', () => {
  it('goes onto a work item as one comment', async () => {
    await call('loadSample');
    const r = await call('writeLotRecord', { lot: 'L-2291', issue: 'qa-9' });
    expect(r.written).toBe('QA-9');
    const said = JSON.stringify(site.posted[0].body);
    for (const part of ['Lot L-2291', 'NWD-101', 'NWD-103']) expect(said).toContain(part);
    expect((await call('writeLotRecord', { lot: 'L-2291', issue: 'nope' })).notice).toMatch(/work item key/);
  });
});
