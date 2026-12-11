// Behaviour held here: every server entry point is charged to the month's fair use, and past the cap none of them calls
// Jira or the public support list. The one exception is the weekly privacy step, which removes closed accounts.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const fake = vi.hoisted(() => ({ kv: new Map<string, unknown>(), written: [] as string[], calls: [] as string[], reported: 0, defs: {} as Record<string, (req: unknown) => Promise<any>> }));
vi.mock('@forge/kvs', () => ({
  kvs: {
    get: async (k: string) => fake.kv.get(k),
    set: async (k: string, v: unknown) => { fake.written.push(k); fake.kv.set(k, structuredClone(v)); },
    delete: async (k: string) => { fake.kv.delete(k); },
  },
}));
vi.mock('@forge/resolver', () => ({
  default: class { define(n: string, f: (r: unknown) => Promise<any>) { fake.defs[n] = f; } getDefinitions() { return fake.defs; } },
}));
vi.mock('@forge/api', () => {
  const requester = () => ({
    requestJira: async (p: string) => { fake.calls.push(String(p)); return { ok: false, status: 404, statusText: 'Not Found', text: async () => '{}' }; },
    requestTeamworkGraph: async () => { fake.calls.push('graph'); return { json: async () => ({}) }; },
  });
  return {
    default: { asUser: requester, asApp: requester },
    route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, x, i) => a + x + (i < v.length ? String(v[i]) : ''), ''),
    fetch: async (u: string) => { fake.calls.push(String(u)); return { ok: false, status: 404, headers: { get: () => null }, json: async () => ({}), text: async () => '' }; },
    privacy: { reportPersonalData: async () => { fake.reported += 1; return []; } },
  };
});

const MESSAGE = 'Monthly fair use reached. The app works again next month.';
const month = () => new Date().toISOString().slice(0, 7);
const GB = () => `meter:${month()}:gbSeconds`;
const req = () => ({ payload: { slug: 'nodejs', name: 'components', value: [], projectKey: 'AB', items: [] }, context: { extension: { issue: { key: 'AB-1' } }, cloudId: 'c' } });
const manifest = fs.readFileSync(path.join(__dirname, '..', 'manifest.yml'), 'utf8');
const handlers = [...manifest.matchAll(/handler: index\.(\w+)/g)].map((m) => m[1]);
const scheduled = ['eraseClosedAccounts', 'dailyRun'];
const actions = handlers.filter((h) => h !== 'handler' && !scheduled.includes(h));
const load = async () => (await import('../server/index')) as any;
const component = { id: 'u-1', name: 'x', product: 'nodejs', version: '20', matters: 'normal', decision: { kind: 'exception', until: '2020-01-01', approver: 'A', approverId: 'acc-1', approverReadAt: '2020-01-01T00:00:00Z', reason: 'r', decidedAt: '2019-12-01' } };
const seedWork = () => {
  fake.kv.set('sc:components', [component]);
  fake.kv.set('sc:settings', { autoOpen: true, projectKey: 'AB' });
  fake.kv.set('sc:workitems', { 'u-1': 'AB-1' });
};

beforeEach(() => { fake.kv.clear(); fake.written.length = 0; fake.calls.length = 0; fake.reported = 0; });

describe('fair use: every entry point', () => {
  it('the manifest has the resolver, nine actions and two scheduled runs', () => {
    expect(handlers).toHaveLength(12);
    expect(actions).toHaveLength(9);
    expect(manifest).not.toMatch(/webtrigger|\n  consumer:|\n  trigger:/);
  });

  it('is charged', async () => {
    const m = await load();
    for (const [name, run] of Object.entries(m.handler as Record<string, (r: unknown) => Promise<unknown>>)) {
      fake.kv.clear(); fake.written.length = 0;
      await run(req());
      expect(fake.written, name).toContain(GB());
    }
    for (const name of [...actions, ...scheduled]) {
      fake.kv.clear(); fake.written.length = 0;
      await m[name]({});
      expect(fake.written, name).toContain(GB());
    }
  });

  it('past 500 GB seconds a screen call calls nothing and says the one line', async () => {
    const m = await load();
    for (const [name, run] of Object.entries(m.handler as Record<string, (r: unknown) => Promise<any>>)) {
      fake.kv.clear(); fake.calls.length = 0;
      fake.kv.set(GB(), 500);
      expect(await run(req()), name).toMatchObject({ ok: false, error: MESSAGE, over: true });
      expect(fake.calls, name).toEqual([]);
    }
  });

  it('past 500 GB seconds an action calls nothing and says the one line', async () => {
    const m = await load();
    for (const name of actions) {
      fake.kv.clear(); fake.calls.length = 0;
      fake.kv.set(GB(), 500);
      expect(await m[name]({ product: 'nodejs', version: '20' }), name).toMatch(new RegExp(`^Not (saved|read)\\. ${MESSAGE.replace(/\./g, '\\.')}$`));
      expect(fake.calls, name).toEqual([]);
    }
  });

  it('past 500 GB seconds the daily run calls nothing, and under it the same list is worked on', async () => {
    const m = await load();
    seedWork();
    await m.dailyRun();
    expect(fake.calls.length).toBeGreaterThan(0);
    fake.kv.clear(); fake.calls.length = 0;
    seedWork();
    fake.kv.set(GB(), 500);
    await m.dailyRun();
    expect(fake.calls).toEqual([]);
  });

  it('the weekly privacy step still runs past the cap, and is charged', async () => {
    const m = await load();
    seedWork();
    fake.kv.set(GB(), 500);
    await m.eraseClosedAccounts();
    expect(fake.reported).toBe(1);
    expect(fake.written).toContain(GB());
  });

  it('the screen shows that line alone', () => {
    const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
    expect(app).toContain('if (over) return');
  });
});
