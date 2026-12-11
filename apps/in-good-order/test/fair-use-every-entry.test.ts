// Every way into the server counts against the monthly use. Past it, nothing is read from Jira, and a request can still move.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), outside: [] as string[], put: [] as { url: string; body: any }[], pushed: 0, clock: 0, step: 0 }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => site.store.get(k),
  set: async (k: string, v: unknown) => void site.store.set(k, v),
  delete: async (k: string) => void site.store.delete(k),
} }));
vi.mock('@forge/events', () => ({ Queue: class { push = async () => { site.clock += site.step; site.pushed++; return { jobId: 'j' }; }; } }));
vi.mock('@forge/api', async (orig) => {
  const real = await orig<typeof import('@forge/api')>();
  const requestJira = async (url: unknown, init?: any) => {
    const u = String((url as any)?.value ?? url);
    site.clock += site.step;
    if (init?.method === 'PUT') site.put.push({ url: u, body: JSON.parse(init.body) });
    else site.outside.push(u);
    // a request with a file that was never checked
    if (/\/issue\/(HM-2|10001)\?fields=/.test(u)) return { ok: true, status: 200, json: async () => ({ key: 'HM-2', id: '10001', fields: { summary: 's', project: { key: 'HM' }, labels: [], attachment: [{ id: '1', filename: 'a.pdf', size: 1, mimeType: 'x', created: '2026-12-01T00:00:00Z' }] } }), text: async () => '' };
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
  };
  const client = { requestJira, requestTeamworkGraph: async () => { site.outside.push('graph'); return { ok: false, status: 404, json: async () => ({}) }; } };
  return { ...real, default: { asUser: () => client, asApp: () => client } };
});

import * as server from '../src/index';
import { FAIR_USE_FULL } from '../src/fair-use';
import { plainError } from '../static/ui/src/copy';

const month = new Date().toISOString().slice(0, 7);
const GB = `meter:${month}:gbSeconds`;
const FILES = `meter:${month}:runs`;
const used = () => (site.store.get(GB) as number | undefined) ?? 0;
const context = { extension: { issue: { key: 'HM-2' } } };
const call = (functionKey: string, payload: object = {}, ctx: object = context) =>
  (server.handler as any)({ call: { functionKey, payload }, context: ctx }, { principal: { accountId: 'agent-1' } }) as Promise<any>;
const attached = { attachment: { issueId: '10001', fileName: 'a.pdf' } };
const nextMonth = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1)).toISOString();

const ACTIONS = ['documentsStatus', 'whatIsMissing', 'testAttachment', 'resendMessage', 'saveCustomerMessage', 'proposeSlots'] as const;
const OTHERS = ['handler', 'onAttachment', 'runOnArrival', 'onDeleted'];
const asked = { issueKey: 'HM-2', attachmentId: '5', text: 'x', projectKey: 'HM' };

const resolvers = [...readFileSync(new URL('../src/resolvers.ts', import.meta.url), 'utf8').matchAll(/^define\('(\w+)'/gm)].map((m) => m[1]);

beforeEach(() => {
  site.store.clear();
  site.outside = [];
  site.put = [];
  site.pushed = 0;
  // each look at the clock is a second later, so a counted call has a cost
  let t = 0;
  vi.restoreAllMocks();
  vi.spyOn(Date, 'now').mockImplementation(() => (t += 1000));
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('every function of the manifest', () => {
  it('is one this file tries', () => {
    const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    const handlers = [...manifest.matchAll(/handler: server\.(\w+)/g)].map((m) => m[1]);
    expect(handlers.sort()).toEqual([...ACTIONS, ...OTHERS].sort());
  });
  it('has every screen call behind the one gate', () => {
    const src = readFileSync(new URL('../src/resolvers.ts', import.meta.url), 'utf8');
    expect(src.match(/resolver\.define\(/g)?.length).toBe(1);
    expect(resolvers.length).toBe(25);
  });
});

describe('every way in is counted', () => {
  it('counts each screen call', async () => {
    for (const name of resolvers) {
      site.store.delete(GB);
      await call(name).catch(() => undefined);
      expect(used(), name).toBeGreaterThan(0);
    }
  });
  it('counts each chat and outside tool call', async () => {
    for (const name of ACTIONS) {
      site.store.delete(GB);
      await (server as any)[name](asked, { principal: { accountId: 'a' } }).catch(() => undefined);
      expect(used(), name).toBeGreaterThan(0);
    }
  });
  it('counts a file event and the run that follows it', async () => {
    await server.onAttachment(attached);
    expect(used()).toBeGreaterThan(0);
    site.store.delete(GB);
    await server.runOnArrival({ body: { issueId: '10001', token: site.store.get('pending:10001') } });
    expect(used()).toBeGreaterThan(0);
  });
});

describe('past the monthly use', () => {
  beforeEach(() => { site.store.set(GB, 500); });

  it('has one message', () => {
    expect(FAIR_USE_FULL).toBe('Monthly fair use reached. Checks start again next month. A request that was not checked can still move.');
    expect(plainError(new Error(`There was an error invoking the function - ${FAIR_USE_FULL}`))).toBe(FAIR_USE_FULL);
  });
  it('answers every screen call with it and reads nothing from Jira', async () => {
    for (const name of resolvers) await expect(call(name, {}, {}), name).rejects.toThrow(FAIR_USE_FULL);
    expect(site.outside).toEqual([]);
    expect(site.put).toEqual([]);
  });
  it('lets the open request that was never checked move: one mark until the month ends, and one line in the log', async () => {
    await expect(call('getState')).rejects.toThrow(FAIR_USE_FULL);
    expect(site.put).toEqual([{ url: '/rest/api/3/issue/HM-2/properties/cg.iggo.paused', body: { until: nextMonth } }]);
    expect(console.log).toHaveBeenCalledTimes(1);
  });
  it('takes the request from the page, never from what the screen sends', async () => {
    await expect(call('markComplete', { issueKey: 'OTHER-1' }, {})).rejects.toThrow(FAIR_USE_FULL);
    expect(site.put).toEqual([]);
  });
  it('answers every chat and outside tool call with it', async () => {
    for (const name of ACTIONS) expect(await (server as any)[name](asked, {}), name).toBe(FAIR_USE_FULL);
    expect(site.outside).toEqual([]);
    expect(site.put).toEqual([]);
  });
  it('queues no check for a new file, and lets that request move', async () => {
    await server.onAttachment(attached);
    expect(site.pushed).toBe(0);
    expect(site.put.map((p) => p.url)).toEqual(['/rest/api/3/issue/10001/properties/cg.iggo.paused']);
    expect(site.outside.some((u) => u.includes('/attachment/'))).toBe(false);
  });
  it('checks nothing in a run that was already waiting', async () => {
    site.store.set('pending:10001', 't');
    await server.runOnArrival({ body: { issueId: '10001', token: 't' } });
    expect(site.outside.some((u) => u.includes('/attachment/'))).toBe(false);
    expect(site.put.map((p) => p.url)).toEqual(['/rest/api/3/issue/10001/properties/cg.iggo.paused']);
  });
});

describe('the workflow rule', () => {
  it('holds a request only while its documents are not complete and the use is not spent', () => {
    const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    expect(manifest).toContain(`expression: "issue.properties['cg.iggo.complete'] != null || (issue.properties['cg.iggo.paused'] != null && issue.properties['cg.iggo.paused'].until > new Date().toISOString())"`);
  });
});

describe('at the 300 files of the month', () => {
  it('a file event still lets the request move when its files cannot be checked', async () => {
    site.store.set(FILES, 300);
    site.store.set('pending:10001', 't');
    const service = await import('../src/service');
    vi.spyOn(service, 'readState').mockResolvedValue({ stale: true, attachments: [{}], fairUse: { ok: false } } as any);
    await server.runOnArrival({ body: { issueId: '10001', token: 't' } });
    expect(site.put.map((p) => p.url)).toEqual(['/rest/api/3/issue/10001/properties/cg.iggo.paused']);
  });
});

describe('a function that never opens a file runs small', () => {
  const SMALL = ['on-attachment', 'on-deleted', 'fn-save-message', 'fn-propose-slots'];
  const manifest = () => readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const block = (key: string) => manifest().split(`    - key: ${key}\n      handler:`)[1].split('\n    - key:')[0].split('\nresources:')[0];

  it('says so in the manifest, and only those four do', () => {
    for (const key of SMALL) expect(block(key), key).toContain('runtime:\n        memoryMB: 256');
    expect(manifest().match(/memoryMB: 256/g)?.length).toBe(4);
  });
  it('is counted at its own size: one second is a quarter of a GB second', async () => {
    vi.spyOn(Date, 'now').mockImplementation(() => site.clock);
    site.step = 1000;
    const runs: [string, () => Promise<unknown>][] = [
      ['onAttachment', () => server.onAttachment(attached)],
      // a request the stand in does not have: one Jira call, one second
      ['saveCustomerMessage', () => server.saveCustomerMessage({ ...asked, issueKey: 'HM-9' }, {})],
      ['proposeSlots', () => server.proposeSlots(asked, {})],
    ];
    for (const [name, run] of runs) {
      site.store.delete(GB);
      await run();
      expect(used(), name).toBeCloseTo(0.25, 5);
    }
    site.step = 0;
  });
});
