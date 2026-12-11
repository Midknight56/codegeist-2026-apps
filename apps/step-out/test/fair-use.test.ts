// A free site never costs more than its monthly use: every server entry point is counted, and past the cap it makes no call to Jira.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { mem, world } = vi.hoisted(() => ({ mem: new Map<string, unknown>(), world: { jira: [] as string[], pushed: [] as unknown[], reported: 0 } }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
vi.mock('@forge/events', () => ({ Queue: class { async push(x: unknown) { world.pushed.push(x); } } }));
vi.mock('@forge/api', async () => {
  const call = async (p: unknown) => { world.jira.push(String((p as any)?.value ?? p)); return { ok: true, status: 200, json: async () => ({}) }; };
  const route = (s: TemplateStringsArray, ...v: unknown[]) => ({ value: s.reduce((a, x, i) => a + x + (i < v.length ? String(v[i]) : ''), '') });
  return { default: { asApp: () => ({ requestJira: call, requestGraph: call }), asUser: () => ({ requestJira: call, requestGraph: call }) }, route, privacy: { reportPersonalData: async () => (world.reported++, []) } };
});
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  const call = async (p: any) => { world.jira.push(String(p?.value ?? p)); return { ok: true, status: 200, json: async () => ({ fields: {}, values: [] }) }; };
  return { ...real, jira: call, teamworkGraph: async () => (world.jira.push('graph'), {}) };
});

import * as app from '../src/index';
import { BACKGROUND_CAP_GB_SECONDS, CAP_GB_SECONDS, FAIR_USE_REACHED } from '../src/fairuse';

const month = new Date().toISOString().slice(0, 7);
const used = (gb: number) => mem.set(`meter:${month}:gbSeconds`, gb);
const runs = () => (mem.get(`meter:${month}:runs`) as number | undefined) ?? 0;
const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
const entries = [...manifest.matchAll(/handler: server\.(\w+)/g)].map((m) => m[1]);
const person = { principal: { accountId: 'dana' } };
const ask = (functionKey: string, payload: object = {}) => (app.handler as any)({ call: { functionKey, payload }, context: { extension: { issue: { key: 'PG-1' } } } }, person);
const ACTIONS = ['whoCanApprove', 'routeIsValid', 'explainRoute', 'mustIStepOutAction', 'declareInterest', 'proposeSameName', 'roundStatusAction'] as const;

beforeEach(() => {
  mem.clear();
  Object.assign(world, { jira: [], pushed: [], reported: 0 });
  mem.set('keepers', ['priya']);
  mem.set('decl:dana', [{ id: 'd-1', person: 'dana', counterparty: 'Acme', otherNames: [], kind: 'ownership', share: 40, since: '2026-01-01' }]);
  mem.set('declidx:dana', true);
});

describe('the cap', () => {
  it('is 500 GB seconds a month for each site, with the money sum written beside it', () => {
    expect(CAP_GB_SECONDS).toBe(500);
    const source = readFileSync(new URL('../src/fairuse.ts', import.meta.url), 'utf8');
    expect(source).toContain('200,000 / 500 = 400 sites');
    expect(source).toContain('$0.0125');
  });
  it('knows every function in the manifest', () => {
    expect(entries.sort()).toEqual(['handler', 'conflictValidate', 'onIssueChanged', 'warnConsumer', 'weeklyReport', ...ACTIONS].sort());
    for (const name of entries) expect(typeof (app as any)[name], name).toBe('function');
  });
});

describe('past the cap nothing calls Jira', () => {
  beforeEach(() => used(CAP_GB_SECONDS));
  it('refuses a screen call with the one message', async () => {
    for (const name of ['panel', 'handOver', 'register', 'checkSupplierList', 'addDeclaration', 'makeSampleProject', 'lookBack', 'fields']) await expect(ask(name), name).rejects.toThrow(FAIR_USE_REACHED);
    expect(world.jira).toEqual([]);
    expect(world.pushed).toEqual([]);
  });
  it('still opens the page with the message, and still lets a person delete what they declared', async () => {
    const init = await ask('init');
    expect(init).toEqual({ fairUseReached: FAIR_USE_REACHED, accountId: 'dana', myCount: 1 });
    await ask('deleteMyDeclarations');
    expect(mem.get('decl:dana')).toBeUndefined();
    expect(world.jira).toEqual([]);
  });
  it('answers every Rovo action with the one message', async () => {
    for (const name of ACTIONS) expect(await (app as any)[name]({ issueKey: 'PG-1' }, person), name).toBe(FAIR_USE_REACHED);
    expect(world.jira).toEqual([]);
  });
  it('never blocks a person: the rule lets the change through and says so once in the log', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    expect(await app.conflictValidate({ user: { accountId: 'dana' }, issue: { key: 'PG-1' } })).toEqual({ result: true });
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0][0])).toContain('fair use');
    expect(world.jira).toEqual([]);
    log.mockRestore();
  });
  it('does no automatic check', async () => {
    await app.onIssueChanged({ eventType: 'avi:jira:created:issue', issue: { key: 'PG-1' } });
    await app.warnConsumer({ body: { key: 'PG-1' } });
    expect(world.jira).toEqual([]);
    expect(world.pushed).toEqual([]);
  });
  it('still makes the weekly personal data report, which is a duty', async () => {
    await app.weeklyReport();
    expect(world.reported).toBe(1);
  });
});

describe('automatic checks stop first, so people keep working', () => {
  it('stops them at 400 and leaves screens and the rule working', async () => {
    expect(BACKGROUND_CAP_GB_SECONDS).toBe(400);
    used(BACKGROUND_CAP_GB_SECONDS);
    await app.onIssueChanged({ eventType: 'avi:jira:created:issue', issue: { key: 'PG-1' } });
    await app.warnConsumer({ body: { key: 'PG-1' } });
    expect(world.pushed).toEqual([]);
    expect(world.jira).toEqual([]);
    expect((await ask('init')).fairUseReached).toBeUndefined();
    await app.conflictValidate({ user: { accountId: 'dana' }, issue: { key: 'PG-1' } });
    expect(world.jira.length).toBeGreaterThan(0);
  });
});

describe('every call under the cap is counted', () => {
  it('counts a screen call, a failed screen call, each action, the rule, both automatic parts and the weekly report', async () => {
    const calls: [string, () => Promise<unknown>][] = [
      ['screen', () => ask('myDeclarations')],
      ['failed screen', () => ask('register').catch(() => {})],
      ...ACTIONS.map((n) => [n, () => (app as any)[n]({ issueKey: 'PG-1' }, person)] as [string, () => Promise<unknown>]),
      ['rule', () => app.conflictValidate({ user: { accountId: 'dana' }, issue: { key: 'PG-1' } })],
      ['event', () => app.onIssueChanged({ eventType: 'avi:jira:created:issue', issue: { key: 'PG-1' } })],
      ['queue', () => app.warnConsumer({ body: { key: 'PG-1' } })],
      ['weekly', () => app.weeklyReport()],
    ];
    for (const [name, run] of calls) {
      const before = runs();
      await run();
      expect(runs(), name).toBe(before + 1);
    }
  });
});

describe('an event that cannot matter never starts the app', () => {
  it('keeps one trigger that passes every new item, and a change only to the approvers or a custom field', () => {
    const triggers = manifest.slice(manifest.indexOf('\n  trigger:'), manifest.indexOf('consumer:'));
    expect(triggers.match(/- key:/g)).toHaveLength(1);
    expect(triggers).toContain('key: step-out-issue-changed');
    expect(triggers).toContain('- avi:jira:created:issue');
    expect(triggers).toContain('- avi:jira:updated:issue');
    expect(triggers).toContain("expression: event.eventType == 'avi:jira:created:issue' || (event.changelog != null && event.changelog.items.some(item => item.field == 'Approvers' || (item.fieldId != null && item.fieldId.includes('customfield_'))))");
    expect(triggers).toContain('onError: RECEIVE_AND_LOG');
  });
});

describe('the screen past the cap', () => {
  const page = readFileSync(new URL('../static/ui/src/Page.tsx', import.meta.url), 'utf8');
  it('shows the message from the server and a two press erase, and nothing else to press', () => {
    expect(page).toContain('if (init.fairUseReached) return <OverCap message={init.fairUseReached} count={init.myCount} />;');
    const over = page.slice(page.indexOf('function OverCap'), page.indexOf('function OverCap') + 1200);
    expect(over).toContain('Erase my declarations');
    expect(over).toContain('Yes, erase my declarations');
    expect(over.match(/invoke\(/g)).toEqual(['invoke(']);
  });
});
