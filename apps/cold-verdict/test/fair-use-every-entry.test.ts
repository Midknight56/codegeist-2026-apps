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
const attached = { attachment: { id: '1', issueId: '10001', fileName: 'logger.csv', size: 10 } };

/** The rovo functions of the manifest and the export behind each. */
const ACTIONS = ['saveNoteAction', 'proposeColumnsAction', 'getLotLedgerAction', 'proposeProfileAction', 'judgeRecordAction', 'excursionsAction', 'productProfileAction', 'peekFileAction', 'listLotsAction', 'listHoldsAction', 'simulateAction'] as const;
const OTHERS = ['handler', 'onAttachment', 'eraseClosedAccounts'];

beforeEach(async () => { site.store.clear(); site.outside = []; });

describe('every function of the manifest', () => {
  it('is one this file tries', () => {
    const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    const handlers = [...manifest.matchAll(/handler: index\.(\w+)/g)].map((m) => m[1]);
    expect(handlers.sort()).toEqual([...ACTIONS, ...OTHERS].sort());
  });
});

describe('every way in is counted', () => {
  it('counts a file event, also on a site that watches no project', async () => {
    await server.onAttachment(attached);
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
});

describe('past the monthly use', () => {
  beforeEach(async () => {
    await call('loadSample');
    site.store.set('cv:watch', ['QA']);
    spend();
    site.outside = [];
  });

  it('says the one message everywhere', async () => {
    expect(server.FULL).toBe('Monthly fair use reached. Saved records still open. Changes start again next month.');
    expect((await call('getState')).notice).toBe(server.FULL);
    expect((await call('saveCompany', { company: 'x' })).notice).toBe(server.FULL);
    for (const name of ACTIONS) expect(await (server as any)[name]({}, owner), name).toBe(server.FULL);
  });
  it('still shows the saved records and their files, and asks Jira nothing', async () => {
    const s = await call('getState');
    expect(s.tickets.length).toBe(3);
    expect((await call('getFile', { ticket: 'NWD-103' })).text).toBeTruthy();
    expect(site.outside).toEqual([]);
  });
  it('asks Jira nothing for people, projects, work item files or teams', async () => {
    expect(await call('findPeople', { query: 'da' })).toMatchObject({ people: [], notice: server.FULL });
    expect(await call('getProjects')).toMatchObject({ projects: [], notice: server.FULL });
    expect(await call('issueFiles', { key: 'QA-1' })).toMatchObject({ files: [], notice: server.FULL });
    expect(await call('readIssueFile', { key: 'QA-1', id: '1' })).toMatchObject({ notice: server.FULL });
    expect(await call('readQualityTeam')).toMatchObject({ teams: [], couldNotRead: server.FULL });
    expect(site.outside).toEqual([]);
  });
  it('does nothing on a file event', async () => {
    await server.onAttachment(attached);
    expect(site.outside).toEqual([]);
    expect(site.store.get('cv:arrivals')).toBeUndefined();
  });
});
