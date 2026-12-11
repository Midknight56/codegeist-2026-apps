// The security rules of docs/BUILD.md as tests on Step Out's real resolvers and its weekly sweep.
// Jira is a small fake that keeps work item properties in memory; storage is an in-memory map.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const report = vi.fn();
vi.mock('@forge/api', async (orig) => {
  const real = await orig<typeof import('@forge/api')>();
  return { ...real, privacy: { reportPersonalData: (...a: unknown[]) => report(...a) } };
});
const props = new Map<string, unknown>();
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  return {
    ...real,
    jira: async (p: { value: string }, init?: { method?: string; body?: string }) => {
      const path = (p as any).value as string;
      const ok = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });
      const prop = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/properties\/(.+)$/);
      if (prop) {
        const k = `${prop[1]}:${prop[2]}`;
        if (init?.method === 'PUT') {
          props.set(k, JSON.parse(init.body!));
          return ok({});
        }
        return props.has(k) ? ok({ value: props.get(k) }) : ok({}, 404);
      }
      if (path === '/rest/api/3/field') return ok([]);
      if (path.startsWith('/rest/api/3/issue/') && path.includes('?fields=')) return ok({ fields: { summary: 'A purchase' } });
      if (path.startsWith('/rest/api/3/user?')) return ok({}, 404);
      if (path.endsWith('/comment')) return ok({});
      return ok({});
    },
  };
});

import { handler } from '../src/resolvers';
import { weeklyReport } from '../src/weekly';
import { heldAccounts } from '../src/store';
import { selftestAllowed } from '../src/selftest-auth';
import * as jira from '../src/jira';

const call = (functionKey: string, payload: object = {}, accountId = 'snoop') => handler({ call: { functionKey, payload }, context: {} } as any, { principal: { accountId } } as any);
const acme = (person: string, extra: object = {}) => ({ id: `d-${person}`, person, counterparty: 'Acme', otherNames: [], kind: 'ownership', share: 12, since: '2026-03-03', ...extra });

beforeEach(() => {
  mem.clear();
  props.clear();
  report.mockReset();
  mem.set('keepers', ['priya']);
});

describe('rule 4: nobody learns another person\'s entry, not even by a yes or no', () => {
  const seen = (v: any) => ({ line: v.line, valid: v.valid, decides: v.decides, noted: v.noted, canHandOver: v.canHandOver, mustStepOut: v.mustStepOut });
  it('a person who is not the keeper cannot name another person as an approver', async () => {
    await expect(call('setIssueData', { issueKey: 'AB-1', counterparty: 'Acme Ltd', approvers: ['target'] }, 'snoop')).rejects.toThrow('Only the keeper');
    expect(props.get('AB-1:stepout.approvers')).toBeUndefined();
  });
  it('a person may add only themselves', async () => {
    const out: any = await call('setIssueData', { issueKey: 'AB-1', counterparty: 'Acme Ltd', addMe: true, approvers: ['target'] }, 'snoop');
    expect(props.get('AB-1:stepout.approvers')).toEqual(['snoop']);
    expect(out.approvers).toEqual(['snoop']);
  });
  it('the keeper may name approvers', async () => {
    await call('setIssueData', { issueKey: 'AB-1', counterparty: 'Acme Ltd', approvers: ['target', 'omar'] }, 'priya');
    expect(props.get('AB-1:stepout.approvers')).toEqual(['target', 'omar']);
  });
  it('a viewer sees the same panel whether or not an approver has a declaration', async () => {
    mem.set('decl:target', [acme('target')]);
    // Approvers set through the Approvers field are outside our control, so the panel itself must not answer: two work items, one with a conflict.
    props.set('AB-1:stepout.counterparty', 'Acme Ltd');
    props.set('AB-1:stepout.approvers', ['target', 'omar']);
    props.set('AB-2:stepout.counterparty', 'Other Co');
    props.set('AB-2:stepout.approvers', ['target', 'omar']);
    const conflict: any = await call('panel', { issueKey: 'AB-1' }, 'snoop');
    const clear: any = await call('panel', { issueKey: 'AB-2' }, 'snoop');
    expect(seen(conflict)).toEqual(seen(clear));
    expect(conflict.line).toBe('');
    expect(conflict.valid).toBe(true);
    expect(conflict.decides).toEqual([]);
  });
  it('a viewer is not told that a route is short because of a conflict', async () => {
    mem.set('settings', { rules: { ownershipThresholdPercent: 10, formerEmployerYears: 2, keeperIsDeputy: false }, defaultNeeded: 1 });
    mem.set('decl:target', [acme('target')]);
    props.set('AB-1:stepout.counterparty', 'Acme Ltd');
    props.set('AB-1:stepout.approvers', ['target']); // one approver, and that person must step out: no valid route
    props.set('AB-2:stepout.counterparty', 'Other Co');
    props.set('AB-2:stepout.approvers', ['target']);
    const conflict: any = await call('panel', { issueKey: 'AB-1' }, 'snoop');
    const clear: any = await call('panel', { issueKey: 'AB-2' }, 'snoop');
    expect(seen(conflict)).toEqual(seen(clear));
    expect(conflict.valid).toBe(true);
    expect(((await call('panel', { issueKey: 'AB-1' }, 'priya')) as any).valid).toBe(false);
  });
  it('a noted entry is not shown to someone else, and is shown to the keeper', async () => {
    mem.set('decl:target', [acme('target', { noted: { reason: 'A blind trust holds the shares', by: 'priya', at: '2026-03-10' } })]);
    props.set('AB-1:stepout.counterparty', 'Acme Ltd');
    props.set('AB-1:stepout.approvers', ['target', 'omar']);
    expect(((await call('panel', { issueKey: 'AB-1' }, 'snoop')) as any).noted).toBe(false);
    expect(((await call('panel', { issueKey: 'AB-1' }, 'priya')) as any).noted).toBe(true);
  });
  it('the keeper and the person themselves see the line', async () => {
    mem.set('decl:target', [acme('target')]);
    props.set('AB-1:stepout.counterparty', 'Acme Ltd');
    props.set('AB-1:stepout.approvers', ['target', 'omar']);
    expect(((await call('panel', { issueKey: 'AB-1' }, 'priya')) as any).line).toContain('target must step out.');
    expect(((await call('panel', { issueKey: 'AB-1' }, 'target')) as any).line).toContain('You must step out.');
  });
  it('after the hand over the conflicted person is no longer an approver, and the note on the work item names no reason', async () => {
    mem.set('decl:target', [acme('target')]);
    props.set('AB-1:stepout.counterparty', 'Acme Ltd');
    props.set('AB-1:stepout.approvers', ['target', 'omar']);
    await call('handOver', { issueKey: 'AB-1' }, 'target');
    expect(props.get('AB-1:stepout.approvers')).toEqual(['omar']);
    const other: any = await call('panel', { issueKey: 'AB-1' }, 'snoop');
    expect(other.line).toBe('An approver stepped out. The person who decides is set by the register keeper.'); // the one line after a person's own hand over
    expect(other.line).not.toMatch(/12%|share|Acme|target/);
  });
  it('someone else cannot hand over', async () => {
    mem.set('decl:target', [acme('target')]);
    props.set('AB-1:stepout.counterparty', 'Acme Ltd');
    props.set('AB-1:stepout.approvers', ['target', 'omar']);
    await expect(call('handOver', { issueKey: 'AB-1' }, 'snoop')).rejects.toThrow('Only the person who must step out, or the keeper');
    expect(props.get('AB-1:stepout.approvers')).toEqual(['target', 'omar']);
  });
  it('declarations are saved and read under the caller only', async () => {
    await call('addDeclaration', { counterparty: 'Acme', kind: 'relative', since: '2026-03-03', person: 'victim', accountId: 'victim' }, 'snoop');
    expect(mem.get('decl:snoop')).toBeTruthy();
    expect(mem.get('decl:victim')).toBeUndefined();
    mem.set('decl:victim', [acme('victim')]);
    const mine: any = await call('myDeclarations', { accountId: 'victim' }, 'snoop');
    expect(JSON.stringify(mine)).not.toContain('victim');
  });
});

describe('rule 3: keeper calls check the caller on the server', () => {
  it('refuses a person who is not a keeper on the register, the notes and the settings', async () => {
    mem.set('decl:target', [acme('target')]);
    await expect(call('register', {}, 'snoop')).rejects.toThrow('Only the keeper');
    await expect(call('noteDeclaration', { person: 'target', id: 'd-target', reason: 'a long enough reason' }, 'snoop')).rejects.toThrow('Only the keeper');
    await expect(call('addOtherName', { person: 'target', id: 'd-target', name: 'X' }, 'snoop')).rejects.toThrow('Only the keeper');
    await expect(call('setDeputy', { person: 'target', deputies: ['omar'] }, 'snoop')).rejects.toThrow('Only the keeper');
    await expect(call('saveSettings', { settings: {} }, 'snoop')).rejects.toThrow('Only the keeper');
    expect((mem.get('decl:target') as any[])[0].noted).toBeUndefined();
  });
  it('lets the keeper read the register', async () => {
    mem.set('declIndex', ['target']);
    mem.set('decl:target', [acme('target')]);
    const out: any = await call('register', {}, 'priya');
    expect(out.rows).toHaveLength(1);
  });
});

describe('the weekly report: closed accounts are erased everywhere', () => {
  it('erases declarations, round answers and every mention in the keeper and deputy lists', async () => {
    mem.set('held', [{ id: 'gone', lastOpened: new Date().toISOString() }, { id: 'stay', lastOpened: new Date().toISOString() }]);
    mem.set('decl:gone', [acme('gone')]);
    mem.set('decl:stay', [acme('stay')]);
    mem.set('declIndex', ['gone', 'stay']);
    mem.set(`round:${new Date().getUTCFullYear()}:gone`, { at: 'x', nothingNew: true });
    mem.set('keepers', ['priya', 'gone']);
    mem.set('deputies', { gone: ['omar'], stay: ['gone', 'omar'] });
    report.mockResolvedValue([{ accountId: 'gone', status: 'closed' }]);
    await weeklyReport();
    expect(mem.get('decl:gone')).toBeUndefined();
    expect(mem.get('decl:stay')).toBeTruthy();
    expect(mem.get(`round:${new Date().getUTCFullYear()}:gone`)).toBeUndefined();
    expect(mem.get('keepers')).toEqual(['priya']);
    expect(mem.get('deputies')).toEqual({ stay: ['omar'] });
    expect((mem.get('held') as any[]).map((a) => a.id)).toEqual(['stay']);
  });
  it('sends at most 90 accounts in one report, and does nothing with no accounts', async () => {
    mem.clear(); // a stored keeper is an account too, so start with nothing at all
    await weeklyReport();
    expect(report).not.toHaveBeenCalled();
    mem.set('held', Array.from({ length: 150 }, (_, i) => ({ id: `u${i}` })));
    report.mockResolvedValue([]);
    await weeklyReport();
    expect(report).toHaveBeenCalledTimes(2);
    expect((report.mock.calls[0][0] as any[]).length).toBe(90);
  });
  it('saving a declaration records the account, so the report lists it', async () => {
    mem.clear();
    await call('addDeclaration', { counterparty: 'Acme', kind: 'relative', since: '2026-03-03' }, 'u1');
    expect((await heldAccounts()).map((a) => a.id)).toEqual(['u1']);
  });
});

describe('rules 1 and 2: the self test and the way a call runs', () => {
  const src = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  it('the committed manifest has no web trigger and no self test', () => {
    expect(src('manifest.yml')).not.toMatch(/webtrigger:|selftest/i);
    expect(src('manifest.yml')).toMatch(/report:personal-data/);
  });
  it('the self test never touches the live keeper list, reads its key from a header, and shows no stack', () => {
    const t = src('src/selftest.ts');
    expect(t).not.toMatch(/setKeepers|getKeepers|runAsApp|queryParameters\?\.key|\.stack/);
    expect(t).toMatch(/selftestAllowed\(req\.headers/);
  });
  it('the gate needs the secret in a header', () => {
    const secret = 'a-long-random-secret-value-1234';
    expect(selftestAllowed({ 'x-selftest-key': [secret] }, secret)).toBe(true);
    expect(selftestAllowed({}, secret)).toBe(false);
    expect(selftestAllowed({ 'x-selftest-key': ['nope'] }, secret)).toBe(false);
    expect(selftestAllowed({ 'x-selftest-key': [secret] }, undefined)).toBe(false);
  });
  it('a call chain is the person unless it runs inside withApp, even when two run together', async () => {
    const inner = jira.withApp(async () => {
      await new Promise((r) => setTimeout(r, 15));
      return jira.currentActor();
    });
    await new Promise((r) => setTimeout(r, 5));
    expect(jira.currentActor()).toBe('user');
    expect(await inner).toBe('app');
  });
});

describe('the Rovo actions: the caller only, the keeper only, refusals save nothing', () => {
  const ctx = (id: string) => ({ principal: { accountId: id } });
  it('every action refuses when no person is signed in', async () => {
    const a = await import('../src/actions');
    for (const fn of [a.mustIStepOutAction, a.declareInterest, a.proposeSameName, a.whoCanApprove, a.routeIsValid, a.explainRoute]) {
      expect(await fn({ counterparty: 'Acme', kind: 'relative', since: '2026-03-03', nameA: 'A Co', nameB: 'B Co', issueKey: 'AB-1' }, {})).toMatch(/^(Not saved|Could not answer). No signed in person/);
    }
  });
  it('must-i-step-out answers from the caller\'s own declarations only', async () => {
    const { mustIStepOutAction } = await import('../src/actions');
    mem.set('decl:target', [acme('target')]);
    const other = JSON.parse(await mustIStepOutAction({ counterparty: 'Acme Ltd' }, ctx('snoop')));
    expect(other).toMatchObject({ mustStepOut: false, because: null });
    mem.set('decl:snoop', [acme('snoop')]);
    const own = JSON.parse(await mustIStepOutAction({ counterparty: 'Acme Ltd' }, ctx('snoop')));
    expect(own.mustStepOut).toBe(true);
    expect(own.because).toBe('You declared a 12% share in Acme on 3 Mar 2026.');
  });
  it('declare-interest saves under the caller whatever the inputs name, and refuses a bad kind, share and date', async () => {
    const { declareInterest } = await import('../src/actions');
    const ok = await declareInterest({ counterparty: 'Acme', kind: 'relative', since: '2026-03-03', person: 'victim', accountId: 'victim' }, ctx('snoop'));
    expect(ok).toMatch(/"saved":true/);
    expect(mem.get('decl:snoop')).toBeTruthy();
    expect(mem.get('decl:victim')).toBeUndefined();
    for (const bad of [{ kind: 'friend' }, { kind: 'ownership', share: 101 }, { kind: 'relative', since: '2999-01-01' }]) {
      const out = await declareInterest({ counterparty: 'Acme', kind: 'relative', since: '2026-03-03', ...bad }, ctx('snoop'));
      expect(out, JSON.stringify(bad)).toMatch(/^Not saved\..*Nothing was saved\.$/);
    }
    expect((mem.get('decl:snoop') as any[]).length).toBe(1);
  });
  it('propose-same-name refuses anyone but the keeper, and saves a proposal for the keeper', async () => {
    const { proposeSameName } = await import('../src/actions');
    expect(await proposeSameName({ nameA: 'Harbour Catering', nameB: 'Harbor Catering Inc.' }, ctx('snoop'))).toMatch(/^Not saved\. Only the keeper/);
    expect(mem.get('samename')).toBeUndefined();
    expect(await proposeSameName({ nameA: 'Harbour Catering', nameB: 'Harbor Catering Inc.' }, ctx('priya'))).toMatch(/^Saved as a proposal/);
    expect((mem.get('samename') as any[]).length).toBe(1);
  });
  it('accepting a proposal needs the keeper, and adds the other name to the matching declarations', async () => {
    mem.set('samename', [{ a: 'Harbour Catering', b: 'Harbor Catering Inc.', by: 'priya', at: 'x' }]);
    mem.set('declIndex', ['target']);
    mem.set('decl:target', [acme('target', { counterparty: 'Harbour Catering' })]);
    await expect(call('acceptSameName', { index: 0 }, 'snoop')).rejects.toThrow('Only the keeper');
    await call('acceptSameName', { index: 0 }, 'priya');
    expect((mem.get('decl:target') as any[])[0].otherNames).toEqual(['Harbor Catering Inc.']);
  });
  it('who-can-approve gives a person who is not affected nothing about declarations', async () => {
    const { whoCanApprove } = await import('../src/actions');
    mem.set('decl:target', [acme('target')]);
    props.set('AB-1:stepout.counterparty', 'Acme Ltd');
    props.set('AB-1:stepout.approvers', ['target', 'omar']);
    const out = JSON.parse(await whoCanApprove({ issueKey: 'AB-1' }, ctx('snoop')));
    expect(out.line).toBeNull();
    expect(out.valid).toBe(true);
    expect(out.decidesInstead).toEqual([]);
    expect(JSON.stringify(out)).not.toMatch(/12%|share|eclared|step out|stepped/);
    const keeper = JSON.parse(await whoCanApprove({ issueKey: 'AB-1' }, ctx('priya')));
    expect(keeper.line).toContain('must step out');
  });
  it('presentation view is the keeper\'s switch', async () => {
    await expect(call('setPresentation', { on: true }, 'snoop')).rejects.toThrow('Only the keeper');
    await call('setPresentation', { on: true }, 'priya');
    expect(((await call('init', {}, 'snoop')) as any).presentation).toBe(true);
  });
});
