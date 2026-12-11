// Behaviour held here: every server entry point is charged to the month's fair use, and past the cap none of them calls
// Jira. A free site can then cost no more than the cap.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const fake = vi.hoisted(() => ({ kv: new Map<string, unknown>(), written: [] as string[], calls: [] as string[], defs: {} as Record<string, (req: unknown) => Promise<any>> }));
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
  return { default: { asUser: requester, asApp: requester }, route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, x, i) => a + x + (i < v.length ? String(v[i]) : ''), '') };
});

const MESSAGE = 'Monthly fair use reached. The app works again next month.';
const month = () => new Date().toISOString().slice(0, 7);
const GB = () => `meter:${month()}:gbSeconds`;
const req = () => ({ payload: { projectKey: 'AB', name: 'answers' }, context: { extension: { project: { key: 'AB', id: '1' }, issue: { key: 'AB-1' } }, cloudId: 'c' } });
const manifest = fs.readFileSync(path.join(__dirname, '..', 'manifest.yml'), 'utf8');
const actions = [...manifest.matchAll(/handler: rovo\.(\w+)/g)].map((m) => m[1]);

const load = async () => ({
  screens: ((await import('../src/index.js')) as any).handler as Record<string, (r: unknown) => Promise<any>>,
  rovo: (await import('../server/rovo-forge')) as unknown as Record<string, (p: unknown) => Promise<string>>,
});

beforeEach(() => { fake.kv.clear(); fake.written.length = 0; fake.calls.length = 0; });

describe('fair use: every entry point', () => {
  it('the manifest has the screen resolver and eight actions, and nothing else that runs', async () => {
    expect([...manifest.matchAll(/handler: ([\w.]+)/g)].map((m) => m[1]).filter((h) => !h.startsWith('rovo.'))).toEqual(['index.handler']);
    expect(actions).toHaveLength(8);
    expect(manifest).not.toMatch(/scheduledTrigger|webtrigger|\n  consumer:|\n  trigger:/);
  });

  it('is charged', async () => {
    const m = await load();
    for (const [name, run] of Object.entries(m.screens)) {
      fake.kv.clear(); fake.written.length = 0;
      await run(req());
      expect(fake.written, name).toContain(GB());
    }
    for (const name of actions) {
      fake.kv.clear(); fake.written.length = 0;
      await m.rovo[name]({ projectKey: 'AB' });
      expect(fake.written, name).toContain(GB());
    }
  });

  it('past 500 GB seconds a screen call reads nothing from Jira and says the one line', async () => {
    const m = await load();
    for (const [name, run] of Object.entries(m.screens)) {
      fake.kv.clear(); fake.calls.length = 0;
      fake.kv.set(GB(), 500);
      expect(await run(req()), name).toMatchObject({ ok: false, error: MESSAGE, over: true });
      expect(fake.calls, name).toEqual([]);
    }
  });

  it('past 500 GB seconds an action reads and writes nothing and says the one line', async () => {
    const m = await load();
    for (const name of actions) {
      fake.kv.clear(); fake.calls.length = 0;
      fake.kv.set(GB(), 500);
      expect(await m.rovo[name]({ projectKey: 'AB', issueKey: 'AB-1' }), name).toMatch(new RegExp(`^Not (saved|read)\\. ${MESSAGE.replace(/\./g, '\\.')}$`));
      expect(fake.calls, name).toEqual([]);
    }
  });

  it('the screen shows that line alone, with no stamp, and Settings shows the count', () => {
    const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
    expect(app).toContain('if (over) return');
    expect(app).toContain('state.fairUse.used');
  });
});
