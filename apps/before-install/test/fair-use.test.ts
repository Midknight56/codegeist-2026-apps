// Behaviour held here: every server entry point is charged to the month's fair use, and past the cap none of them calls
// Jira or a public list, with two named exceptions: deciding on a request (the workflow rule waits on that decision) and
// the weekly privacy step.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const fake = vi.hoisted(() => ({ kv: new Map<string, unknown>(), written: [] as string[], gb: [] as number[], calls: [] as string[], reported: 0, defs: {} as Record<string, (req: unknown) => Promise<any>> }));
vi.mock('@forge/kvs', () => ({
  kvs: {
    get: async (k: string) => fake.kv.get(k),
    set: async (k: string, v: unknown) => { fake.written.push(k); if (k.endsWith(':gbSeconds')) fake.gb.push(v as number); fake.kv.set(k, structuredClone(v)); },
    delete: async (k: string) => { fake.kv.delete(k); },
    query: () => {
      let prefix = '';
      const q = {
        where: (_p: string, c: { values: string[] }) => { prefix = c.values[0]; return q; },
        limit: () => q,
        cursor: () => q,
        getMany: async () => ({ results: [...fake.kv].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value })) }),
      };
      return q;
    },
  },
  WhereConditions: { beginsWith: (v: string) => ({ condition: 'BEGINS_WITH', values: [v] }) },
}));
vi.mock('@forge/resolver', () => ({
  default: class { define(n: string, f: (r: unknown) => Promise<any>) { fake.defs[n] = f; } getDefinitions() { return fake.defs; } },
}));
vi.mock('@forge/api', () => {
  const requester = () => ({
    requestJira: async (p: string) => {
      fake.calls.push(String(p));
      const ok = /mypermissions|myself/.test(String(p));
      const body = String(p).includes('myself') ? { accountId: 'acc-1', displayName: 'A Person' } : { permissions: { ADMINISTER: { havePermission: true } } };
      return { ok, status: ok ? 200 : 404, statusText: '', text: async () => JSON.stringify(ok ? body : {}) };
    },
    requestTeamworkGraph: async () => { fake.calls.push('graph'); return { json: async () => ({}) }; },
  });
  return {
    default: { asUser: requester, asApp: requester },
    route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, x, i) => a + x + (i < v.length ? String(v[i]) : ''), ''),
    fetch: async (u: string) => { fake.calls.push(String(u)); return { ok: false, status: 404, headers: { get: () => null }, json: async () => ({}), text: async () => '' }; },
    privacy: { reportPersonalData: async () => { fake.reported += 1; return []; } },
  };
});

const MESSAGE = 'Monthly fair use reached. You can still approve or refuse. New checks wait until next month.';
const month = () => new Date().toISOString().slice(0, 7);
const GB = () => `meter:${month()}:gbSeconds`;
const req = (payload: Record<string, unknown> = {}) => ({ payload: { name: 'left-pad', version: '1.3.0', value: {}, entries: [{ name: 'left-pad', version: '1.3.0' }], workItem: 'AB-1', ...payload }, context: { extension: { issue: { key: 'AB-1' } }, cloudId: 'c', accountId: 'acc-1' } });
const manifest = fs.readFileSync(path.join(__dirname, '..', 'manifest.yml'), 'utf8');
const handlers = [...manifest.matchAll(/handler: index\.(\w+)/g)].map((m) => m[1]);
const actions = handlers.filter((h) => h !== 'handler' && h !== 'eraseClosedAccounts' && h !== 'approvedValidator');
const load = async () => (await import('../server/index')) as any;
/** What stays open past the cap: reading what is saved, and deciding. */
const OPEN = ['getState', 'getCheck', 'isApproved', 'openFromPanel', 'approveCheck', 'refuseCheck', 'runCheck'];

beforeEach(() => { fake.kv.clear(); fake.written.length = 0; fake.gb.length = 0; fake.calls.length = 0; fake.reported = 0; });

const sampleRequest = async () => {
  fake.kv.set('cg.sample', { app: 'before-install' });
  return { name: 'garden-utils', version: '2.3.1' }; // a built in example: its files are inside the app
};

describe('fair use: every entry point', () => {
  it('the manifest has the resolver, five actions, one weekly run and the workflow rule', () => {
    expect(handlers).toHaveLength(8);
    expect(actions).toHaveLength(5);
    const rule = manifest.slice(manifest.indexOf('jira:workflowValidator:'), manifest.indexOf('jira:globalPage:'));
    // a run of ours, so it is charged; it answers past the cap too, from stored records (workflow-validator.test.ts)
    expect(rule).toContain('function: bi-approved-fn');
  });

  it('is charged', async () => {
    const m = await load();
    for (const [name, run] of Object.entries(m.handler as Record<string, (r: unknown) => Promise<unknown>>)) {
      fake.kv.clear(); fake.written.length = 0;
      await run(req());
      expect(fake.written, name).toContain(GB());
    }
    for (const name of [...actions, 'eraseClosedAccounts', 'approvedValidator']) {
      fake.kv.clear(); fake.written.length = 0;
      await m[name]({ name: 'left-pad', version: '1.3.0' });
      expect(fake.written, name).toContain(GB());
    }
  });

  it('a check asked in the chat is charged once, not twice', async () => {
    const m = await load();
    const { name, version } = await sampleRequest();
    let clock = Date.now();
    const spy = vi.spyOn(Date, 'now').mockImplementation(() => (clock += 1000)); // every charge of time is then above 0
    await m.checkVersionAction({ name, version });
    spy.mockRestore();
    expect(fake.gb.filter((v, i) => v > (fake.gb[i - 1] ?? 0))).toHaveLength(1);
  });

  it('past the cap every other screen call calls nothing and says the one line', async () => {
    const m = await load();
    for (const [name, run] of Object.entries(m.handler as Record<string, (r: unknown) => Promise<any>>)) {
      if (OPEN.includes(name)) continue;
      fake.kv.clear(); fake.calls.length = 0;
      fake.kv.set(GB(), 500);
      expect(await run(req()), name).toMatchObject({ ok: false, error: MESSAGE });
      expect(fake.calls, name).toEqual([]);
    }
  });

  it('past the cap an action calls nothing and says the one line', async () => {
    const m = await load();
    for (const name of actions) {
      fake.kv.clear(); fake.calls.length = 0;
      fake.kv.set(GB(), 500);
      expect(await m[name]({ name: 'left-pad', version: '1.3.0' }), name).toMatch(/^Not (saved|read|checked)\. Monthly fair use reached\. You can still approve or refuse\. New checks wait until next month\.$/);
      expect(fake.calls, name).toEqual([]);
    }
  });

  it('past the cap the screen opens and carries the line', async () => {
    const m = await load();
    fake.kv.set(GB(), 500);
    const r = await m.handler.getState(req());
    expect(r.state.fairUse).toMatchObject({ ok: false, message: MESSAGE });
    expect(fake.calls.filter((c) => !/mypermissions|myself/.test(c))).toEqual([]); // only who may decide is asked
  });

  it('past the cap a version someone asked for is still checked, 20 times, so its request can be decided', async () => {
    const m = await load();
    const { name, version } = await sampleRequest();
    fake.kv.set('bi:requests', [{ id: 'r1', name, version, state: 'requested', workItem: 'AB-1' }]);
    fake.kv.set(GB(), 500);
    const check = () => m.handler.runCheck(req({ name, version, sample: true }));
    for (let i = 0; i < 20; i++) expect((await check()).ok, `check ${i + 1}`).toBe(true);
    expect(await check()).toMatchObject({ ok: false, error: MESSAGE });
    const yes = await m.handler.approveCheck(req({ name, version, reasons: {} }));
    expect(String(yes.error ?? '')).not.toContain('fair use');
  });

  it('the 200 checks of a month stop new checks only, not the rest of the app', async () => {
    const m = await load();
    const { name, version } = await sampleRequest();
    fake.kv.set(`meter:${month()}:runs`, 200);
    expect(await m.handler.runCheck(req({ name, version, sample: true }))).toMatchObject({ ok: false, error: MESSAGE });
    expect((await m.handler.saveSettings(req({ value: {} }))).ok).toBe(true);
    expect(await m.isApprovedAction({ name, version })).not.toContain('fair use');
  });

  it('past the cap a version nobody asked for, and a comparison, are not read', async () => {
    const m = await load();
    const { name, version } = await sampleRequest();
    fake.kv.set(GB(), 500);
    expect(await m.handler.runCheck(req({ name, version, sample: true }))).toMatchObject({ ok: false, error: MESSAGE });
    fake.kv.set('bi:requests', [{ id: 'r1', name, version, state: 'requested', workItem: 'AB-1' }]);
    expect(await m.handler.runCheck(req({ name, version, from: version, sample: true }))).toMatchObject({ ok: false, error: MESSAGE });
    expect(fake.calls).toEqual([]);
  });

  it('the weekly privacy step still runs past the cap, and is charged', async () => {
    const m = await load();
    fake.kv.set('bi:accounts', ['acc-1']);
    fake.kv.set(GB(), 500);
    await m.eraseClosedAccounts();
    expect(fake.reported).toBe(1);
    expect(fake.written).toContain(GB());
  });

  it('the screen shows the line the server sends', () => {
    const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
    expect(app).toContain('state.fairUse.message');
  });
});
