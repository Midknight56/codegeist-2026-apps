// Every way into the server counts against the monthly use. Past it, nothing asks Jira or anything outside.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), outside: [] as string[] }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => {
  const requestJira = async (url: unknown) => {
    const u = String(url);
    site.outside.push(u);
    const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });
    if (u.includes('mypermissions')) return ok({ permissions: { ADMINISTER: { havePermission: true } } });
    return ok({ displayName: 'Dana Lee' });
  };
  const requestTeamworkGraph = async () => { site.outside.push('graph'); return { ok: true, status: 200, json: async () => ({ data: {} }) }; };
  const client = { requestJira, requestTeamworkGraph, requestGraph: requestTeamworkGraph };
  return {
    default: { asUser: () => client, asApp: () => client },
    route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
    privacy: { reportPersonalData: async () => { site.outside.push('privacy'); return []; } },
  };
});

import * as server from '../server/index';

const month = new Date().toISOString().slice(0, 7);
const KEY = `meter:${month}:gbSeconds`;
// a stood in call takes no time, so the count of runs says that it was counted
const RUNS = `meter:${month}:runs`;
const runs = () => (site.store.get(RUNS) as number | undefined) ?? 0;
const spend = () => { site.store.set(KEY, 500); };
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;
const owner = { principal: { accountId: 'acc-1' } };

/** The rovo functions of the manifest and the export behind each. */
const ACTIONS = ['saveSummaryAction', 'draftBorrowerLetterAction', 'getOpenItemsAction', 'proposeLoanFieldsAction', 'loanStatusAction', 'marksForObjectAction', 'returnPacketAction'] as const;
const OTHERS = ['handler', 'eraseClosedAccounts', 'openDueDates'];

beforeEach(async () => { site.store.clear(); site.outside = []; });

describe('every function of the manifest', () => {
  it('is one this file tries', () => {
    const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    const handlers = [...manifest.matchAll(/handler: index\.(\w+)/g)].map((m) => m[1]);
    expect(handlers.sort()).toEqual([...ACTIONS, ...OTHERS].sort());
  });
});

describe('every way in is counted', () => {
  it('counts the daily dates run, also with reminders off', async () => {
    await server.openDueDates();
    expect(runs()).toBe(1);
  });
  it('counts the weekly erase', async () => {
    await server.eraseClosedAccounts();
    expect(runs()).toBe(1);
  });
  it('counts each chat and outside tool call', async () => {
    for (const name of ACTIONS) {
      site.store.delete(RUNS);
      await (server as any)[name]({}, owner).catch(() => undefined);
      expect(runs(), name).toBe(1);
    }
  });
  it('counts a look at what other loans recorded', async () => {
    await call('objectHistory', { ref: 'L-1', number: 'HM-007' });
    expect(runs()).toBe(1);
  });
});

describe('past the monthly use', () => {
  beforeEach(async () => {
    await call('loadSample');
    site.store.set('lh:remind', { projectKey: 'CON' });
    spend();
    site.outside = [];
  });

  it('says the one message everywhere', async () => {
    expect(server.FULL).toBe('Monthly fair use reached. Saved loans still open. Changes start again next month.');
    expect((await call('getState')).notice).toBe(server.FULL);
    expect((await call('startEmpty', {})).notice).toBe(server.FULL);
    for (const name of ACTIONS) expect(await (server as any)[name]({}, owner), name).toBe(server.FULL);
  });
  it('still shows the loans and their photos, and asks Jira nothing', async () => {
    const s = await call('getState', { ref: 'L-2026-014' });
    expect(s.loan.reference).toBe('L-2026-014');
    const photo = [...site.store.keys()].find((k) => k.startsWith('lh:pic:') && k.split(':').length === 3)!.slice('lh:pic:'.length);
    expect((await call('getPicture', { id: photo })).data).toBeTruthy();
    await call('forWorkItem', { key: 'CON-1' });
    await call('objectHistory', { ref: 'L-2026-014', number: 'HM-007' });
    expect(site.outside).toEqual([]);
  });
  it('asks Jira nothing for people, projects, work items or linked papers', async () => {
    expect(await call('findPeople', { query: 'da' })).toMatchObject({ people: [], notice: server.FULL });
    expect(await call('getProjects')).toMatchObject({ projects: [], notice: server.FULL });
    expect(await call('workItemStatus', { key: 'CON-1' })).toMatchObject({ status: null, notice: server.FULL });
    expect(await call('openWork', { ref: 'L-2026-014' })).toMatchObject({ waiting: [], notice: server.FULL });
    expect(await call('readLinked', { ref: 'L-2026-014' })).toMatchObject({ couldNotRead: server.FULL });
    expect(site.outside).toEqual([]);
  });
  it('opens no work item on the daily run', async () => {
    await server.openDueDates();
    expect(site.outside).toEqual([]);
  });
});
