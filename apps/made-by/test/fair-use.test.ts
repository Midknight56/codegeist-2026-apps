// A free site never costs more than its monthly use: every server entry point is counted, and past the cap it makes no call to Jira.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), calls: [] as string[], reported: 0 }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
vi.mock('@forge/api', () => {
  const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
  const call = async (url: unknown) => { site.calls.push(String(url)); return ok(String(url).includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: true } } } : { displayName: 'Dana Lee', values: [], results: [], issues: [] }); };
  const who = { requestJira: call, requestConfluence: call, requestTeamworkGraph: call };
  return {
    default: { asUser: () => who, asApp: () => who },
    route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
    webTrigger: { getUrl: async () => (site.calls.push('webTrigger'), 'https://example.invalid/x'), deleteUrl: async () => {} },
    privacy: { reportPersonalData: async () => (site.reported++, []) },
  };
});

import * as app from '../server/index';

const month = new Date().toISOString().slice(0, 7);
const used = (gb: number) => site.store.set(`meter:${month}:gbSeconds`, gb);
const runs = () => (site.store.get(`meter:${month}:runs`) as number | undefined) ?? 0;
const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
const entries = [...manifest.matchAll(/handler: index\.(\w+)/g)].map((m) => m[1]);
const ask = (functionKey: string, payload: unknown = {}) => (app.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;
const person = { principal: { accountId: 'acc-1' } };
const ACTIONS = ['proposeOriginAction', 'saveStatementAction', 'proposeRoleAction', 'getGateAction', 'logAssetOriginAction', 'submitBuildAction', 'assetOriginAction', 'releaseGateAction', 'whoIsMissingAction', 'suggestOriginsAction'] as const;
const source = readFileSync(new URL('../server/index.ts', import.meta.url), 'utf8');

beforeEach(async () => { site.store.clear(); await ask('startEmpty', { game: 'g' }); site.calls = []; site.reported = 0; });

describe('the cap', () => {
  it('is 500 GB seconds a month for each site, with the money sum written beside it', () => {
    expect(source).toContain('gbSecondsPerMonth: 500');
    expect(source).toContain('200,000 / 500 = 400 sites');
    expect(source).toContain('$0.0125');
  });
  it('knows every function in the manifest', () => {
    expect(entries.sort()).toEqual(['handler', 'buildIntake', 'eraseClosedAccounts', 'versionReleased', 'gateValidator', ...ACTIONS].sort());
    for (const name of entries) expect(typeof (app as any)[name], name).toBe('function');
  });
});

describe('past the cap nothing calls Jira', () => {
  beforeEach(() => used(500));
  it('still shows the record, to read only, with the one message', async () => {
    const s = await ask('getState');
    expect(s.record.game).toBe('g');
    expect(s.viewer.owner).toBe(false);
    expect(s.notice).toBe(app.FAIR_USE_REACHED);
    expect(site.calls).toEqual([]);
  });
  it('refuses every change with the same message', async () => {
    for (const name of ['saveRecord', 'startEmpty', 'readWork', 'readPeople', 'findPeople', 'intake', 'saveSettings', 'removeGame']) {
      const out = await ask(name, { projectKey: 'ABC', query: 'a' });
      expect(out.notice, name).toBe(app.FAIR_USE_REACHED);
    }
    expect(site.calls).toEqual([]);
  });
  it('answers every Rovo action and tool with the same message', async () => {
    for (const name of ACTIONS) expect(await (app as any)[name]({}, person), name).toBe(app.FAIR_USE_REACHED);
    expect(site.calls).toEqual([]);
  });
  it('lets a transition through and says so once in the log', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    expect(await app.gateValidator({ issue: { key: 'ABC-1' } })).toEqual({ result: true });
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0][0])).toContain('fair use');
    expect(site.calls).toEqual([]);
    log.mockRestore();
  });
  it('does nothing on a release, and still makes the weekly personal data erase, which is a duty', async () => {
    await app.versionReleased({ version: { name: '1.0', projectId: '10000' } });
    expect(site.calls).toEqual([]);
    const before = runs();
    await app.eraseClosedAccounts();
    expect(runs()).toBe(before + 1);
  });
});

describe('the screen past the cap', () => {
  const page = readFileSync(new URL('../static/ui/src/App.tsx', import.meta.url), 'utf8');
  it('does not tell an admin that an admin makes the changes', () => {
    expect(page).toContain('{!state.viewer.owner && state.fairUse.ok && <p className="muted">');
    expect(page).toContain("if (!s.viewer.owner) return s.fairUse.ok ? { ...s, notice: 'Only a Jira admin, or a person an admin named, can do that. Nothing was changed.' } : s;");
  });
});
