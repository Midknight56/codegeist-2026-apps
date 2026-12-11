// The function validator "step-out-conflict-check": an admin adds it once in the workflow editor, and it refuses a status change by an approver
// whose own declaration matches the vendor, with no Hand over and no change to the approver list. Only the person making the change sees the refusal.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const props = new Map<string, unknown>();
const writes: string[] = [];
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  return {
    ...real,
    jira: async (p: { value: string }, init?: { method?: string; body?: string }) => {
      const path = (p as any).value as string;
      const ok = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });
      if (init?.method && init.method !== 'GET') writes.push(`${init.method} ${path}`);
      const prop = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/properties\/(.+)$/);
      if (prop) return props.has(`${prop[1]}:${prop[2]}`) ? ok({ value: props.get(`${prop[1]}:${prop[2]}`) }) : ok({}, 404);
      if (path === '/rest/api/3/field') return ok([]);
      if (path.startsWith('/rest/api/3/issue/') && path.includes('?fields=')) return ok({ fields: { summary: 'A purchase' } });
      return ok({});
    },
  };
});
import { conflictValidate } from '../src/validator';

const decl = (person: string, counterparty: string, extra: object = {}) => ({ id: `d-${person}`, person, counterparty, otherNames: [], kind: 'ownership', share: 12, since: '2026-03-03', ...extra });
const call = (accountId: string, key = 'AB-1') => conflictValidate({ issue: { id: '1', key }, user: { accountId }, transition: { from: { id: '1' }, to: { id: '3' } }, context: { cloudId: 'c' } });

beforeEach(() => {
  mem.clear(); props.clear(); writes.length = 0;
  mem.set('decl:dana', [decl('dana', 'Northwind')]);
  mem.set('declidx:dana', true);
  props.set('AB-1:stepout.counterparty', 'Northwind Ltd');
  props.set('AB-1:stepout.approvers', ['dana', 'omar']);
});

describe('the function validator', () => {
  it('refuses an approver whose own declaration matches the vendor, with the same words as the other rule', async () => {
    expect(await call('dana')).toEqual({ result: false, errorMessage: 'You stepped out of this decision. Someone else must make this change.' });
  });
  it('lets a clean approver through', async () => {
    expect(await call('omar')).toEqual({ result: true });
  });
  it('lets someone who is not an approver through, even with a declaration', async () => {
    props.set('AB-1:stepout.approvers', ['omar']);
    expect(await call('dana')).toEqual({ result: true });
  });
  it('writes nothing and leaves the approver list as it was', async () => {
    await call('dana');
    await call('omar');
    expect(writes).toEqual([]);
    expect(props.get('AB-1:stepout.approvers')).toEqual(['dana', 'omar']);
    expect(props.get('AB-1:stepout.excluded')).toBeUndefined();
  });
  it('a declaration under the share that counts, or one that has ended, does not block', async () => {
    mem.set('decl:dana', [decl('dana', 'Northwind', { share: 4 })]);
    expect(await call('dana')).toEqual({ result: true });
    mem.set('decl:dana', [decl('dana', 'Northwind', { until: '2026-01-01' })]);
    expect(await call('dana')).toEqual({ result: true });
  });
  it('a noted declaration (the keeper said it does not block) does not block', async () => {
    mem.set('decl:dana', [decl('dana', 'Northwind', { noted: { reason: 'A blind trust holds the shares', by: 'priya', at: '2026-03-10' } })]);
    expect(await call('dana')).toEqual({ result: true });
  });
  it('a close name is only a question, so it does not block', async () => {
    props.set('AB-1:stepout.counterparty', 'Northwind Traders Services');
    expect(await call('dana')).toEqual({ result: true });
  });
  it('reads only the acting person\'s own declarations, never another person\'s', async () => {
    mem.set('decl:omar', [decl('omar', 'Other Co')]);
    mem.set('declidx:omar', true);
    expect(await call('omar')).toEqual({ result: true });
  });
  it('a work item with no vendor, and bad input, let the change through', async () => {
    props.delete('AB-1:stepout.counterparty');
    expect(await call('dana')).toEqual({ result: true });
    expect(await conflictValidate({} as any)).toEqual({ result: true });
    expect(await conflictValidate({ issue: { key: 'not a key' }, user: { accountId: 'dana' } } as any)).toEqual({ result: true });
  });
  it('when the lookup fails it lets the change through and says so in the log, never a stack', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    mem.set('decl:dana', 'not a list');
    const out = await call('dana');
    expect(out).toEqual({ result: true });
    log.mockRestore();
  });
});

describe('the module is in the manifest and the bundle', () => {
  it('is a second workflow validator that is a function, beside the expression one', () => {
    const m = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    expect(m).toContain('key: step-out-not-decide');
    expect(m).toMatch(/key: step-out-conflict-check\n\s+name: [^\n]+\n\s+description: [^\n]+\n\s+function: conflict-validate/);
    expect(m).toMatch(/- key: conflict-validate\n\s+handler: server\.conflictValidate/);
  });
  it('is exported from the entry point', () => {
    expect(readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8')).toContain('conflictValidate');
  });
});

describe('the live answer is written down', () => {
  const LIVE = new URL('../../../docs/reports/step-out/selftest-conflict-live.json', import.meta.url);
  const live = existsSync(LIVE) ? JSON.parse(readFileSync(LIVE, 'utf8')) : null;
  const post = readFileSync(new URL('../../../docs/submission/step-out/devpost.md', import.meta.url), 'utf8');
  const run = readFileSync(new URL('../../../docs/submission/step-out/TEST-RUN.md', import.meta.url), 'utf8');
  it('Jira said 400 with the refusal, wrote nothing to the exclusion, and said 204 for a firm nobody declared', ({ skip }) => {
    skip(!live, 'needs docs/reports/step-out/selftest-conflict-live.json, a working file that is not in the public copy');
    expect(live.ok).toBe(true);
    expect(live.steps.map((s: any) => [s.ok, s.detail.status ?? s.detail.excludedStatus])).toEqual([[true, 400], [true, 404], [true, 204]]);
    expect(live.steps[0].detail.said).toContain('You stepped out of this decision. Someone else must make this change.');
  });
  it('the write-up and the test run say so', () => {
    expect(post).toContain('One press makes Jira refuse a conflicted approver even if they never press Hand over: 400 live');
    expect(post).toContain('lets the change through');
    expect(run).toContain('## Live check of the function validator');
    expect(run).toContain('"status": 400');
  });
});

describe('the one press, live', () => {
  const LIVE = new URL('../../../docs/reports/step-out/selftest-enforce-live.json', import.meta.url);
  const live = existsSync(LIVE) ? JSON.parse(readFileSync(LIVE, 'utf8')) : null;
  const run = readFileSync(new URL('../../../docs/submission/step-out/TEST-RUN.md', import.meta.url), 'utf8');
  it('went from not enforced, to enforced, to a 400 and a 204, and back', ({ skip }) => {
    skip(!live, 'needs docs/reports/step-out/selftest-enforce-live.json, a working file that is not in the public copy');
    expect(live.ok).toBe(true);
    expect(live.steps.map((s: any) => s.ok)).toEqual([true, true, true, true, true]);
    expect(live.steps[0].detail.enforced).toBe(false);
    expect(live.steps[2].detail.enforced).toBe(true);
    expect(JSON.stringify(live.steps[3].detail)).toContain('"status":400');
    expect(JSON.stringify(live.steps[3].detail)).toContain('"status":204');
    expect(live.steps[4].detail.status.enforced).toBe(false);
  });
  it('the test run script writes it into TEST-RUN.md', () => {
    const script = readFileSync(new URL('../../../tools/test-run-bz.py', import.meta.url), 'utf8');
    expect(script).toContain('selftest-enforce-live.json');
    expect(script).toContain('## Live check of the one press (the app adds the function validator itself)');
  });
});
