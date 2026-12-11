// A free site never costs more than its monthly use: every server entry point is counted, and past the cap it makes no call to Jira.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { mem, world } = vi.hoisted(() => ({ mem: new Map<string, unknown>(), world: { jira: [] as string[], reported: 0 } }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
vi.mock('@forge/api', () => {
  const call = async (p: unknown) => { world.jira.push(String((p as any)?.value ?? p)); return { ok: true, status: 200, json: async () => ({ issues: [], values: [], fields: {} }) }; };
  const route = (s: TemplateStringsArray, ...v: unknown[]) => ({ value: s.reduce((a, x, i) => a + x + (i < v.length ? String(v[i]) : ''), '') });
  return { default: { asApp: () => ({ requestJira: call, requestGraph: call, requestConfluence: call }), asUser: () => ({ requestJira: call, requestGraph: call, requestConfluence: call }) }, route, privacy: { reportPersonalData: async () => (world.reported++, []) } };
});
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  const call = async (p: any) => { world.jira.push(String(p?.value ?? p)); return { ok: true, status: 200, json: async () => ({ issues: [], values: [], fields: {} }) }; };
  return { ...real, jira: call };
});

import * as app from '../src/index';
import { CAP_GB_SECONDS, FAIR_USE_REACHED } from '../src/fairuse';
import { setReminder } from '../src/reminder';
import { saveDraft, touch } from '../src/store';

const month = new Date().toISOString().slice(0, 7);
const used = (gb: number) => mem.set(`meter:${month}:gbSeconds`, gb);
const runs = () => (mem.get(`meter:${month}:runs`) as number | undefined) ?? 0;
const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
const entries = [...manifest.matchAll(/handler: server\.(\w+)/g)].map((m) => m[1]);
const person = { principal: { accountId: 'dana' } };
const ask = (functionKey: string, payload: object = {}) => (app.handler as any)({ call: { functionKey, payload }, context: {} }, person);
const ACTIONS = ['myLedger', 'myCounts', 'myForgottenWork', 'checkMyDraft', 'saveSectionAction'] as const;

beforeEach(async () => {
  mem.clear();
  Object.assign(world, { jira: [], reported: 0 });
  await saveDraft('dana', { sections: { achievements: 'I closed the billing move.' } });
  await touch('dana');
  await setReminder('dana', 'PG-1');
});

describe('the cap', () => {
  it('is 500 GB seconds a month for each site, with the money sum written beside it', () => {
    expect(CAP_GB_SECONDS).toBe(500);
    const source = readFileSync(new URL('../src/fairuse.ts', import.meta.url), 'utf8');
    expect(source).toContain('200,000 / 500 = 400 sites');
    expect(source).toContain('$0.0125');
    expect(source).toContain('MEMORY_MB = 512');
  });
  it('knows every function in the manifest', () => {
    expect(entries.sort()).toEqual(['handler', 'weeklyReport', ...ACTIONS].sort());
    for (const name of entries) expect(typeof (app as any)[name], name).toBe('function');
  });
});

describe('past the cap nothing calls Jira', () => {
  beforeEach(() => used(CAP_GB_SECONDS));
  it('refuses a screen call with the one message', async () => {
    for (const name of ['countMine', 'saveDraft', 'exportPage', 'spaces', 'noteInfo', 'noteWork', 'makeSampleProject', 'sample', 'setReminder']) await expect(ask(name), name).rejects.toThrow(FAIR_USE_REACHED);
    expect(world.jira).toEqual([]);
  });
  it('still shows a person their own draft, and still lets them erase it', async () => {
    const start = await ask('start');
    expect(start.fairUseReached).toBe(FAIR_USE_REACHED);
    expect(start.draft.sections.achievements).toBe('I closed the billing move.');
    await ask('deleteDraft');
    expect((await ask('start')).draft).toBeNull();
    expect(world.jira).toEqual([]);
  });
  it('answers every Rovo action with the one message', async () => {
    for (const name of ACTIONS) expect(await (app as any)[name]({}, person), name).toBe(FAIR_USE_REACHED);
    expect(world.jira).toEqual([]);
  });
  it('sends no reminder, and still makes the weekly personal data report, which is a duty', async () => {
    await app.weeklyReport();
    expect(world.jira).toEqual([]);
    expect(world.reported).toBe(1);
  });
});

describe('every call under the cap is counted', () => {
  it('counts a screen call, a failed screen call, each action and the weekly run', async () => {
    const calls: [string, () => Promise<unknown>][] = [
      ['screen', () => ask('start')],
      ['failed screen', () => ask('noteInfo').catch(() => {})],
      ...ACTIONS.map((n) => [n, () => (app as any)[n]({}, person)] as [string, () => Promise<unknown>]),
      ['weekly', () => app.weeklyReport()],
    ];
    for (const [name, run] of calls) {
      const before = runs();
      await run();
      expect(runs(), name).toBe(before + 1);
    }
  });
  it('sends the reminder while there is use left', async () => {
    await app.weeklyReport();
    expect(world.jira.some((p) => p.includes('/notify'))).toBe(true);
  });
});

describe('the screen past the cap', () => {
  const page = readFileSync(new URL('../static/ui/src/App.tsx', import.meta.url), 'utf8');
  it('leaves the page only after its last hook, or React breaks the screen', () => {
    const app = page.slice(page.indexOf('export function App()'));
    const leaves = app.indexOf('if (start?.fairUseReached) return');
    expect(app.slice(leaves, app.indexOf('if (!data) {', leaves))).not.toMatch(/\buse[A-Z]\w*\(/);
    expect(leaves).toBeGreaterThan(app.indexOf('useMemo(() => beforeAndAfter()'));
  });
  it('shows the message, the draft to read, and a two press erase', () => {
    expect(page).toContain('if (start?.fairUseReached) return <OverCap message={start.fairUseReached} draft={start.draft} />;');
    const over = page.slice(page.indexOf('function OverCap'), page.indexOf('function OverCap') + 1500);
    expect(over).toContain('Erase my draft');
    expect(over).toContain('Yes, erase my draft');
    expect(over.match(/invoke\(/g)).toEqual(['invoke(']);
  });
});
