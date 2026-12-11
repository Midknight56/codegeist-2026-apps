// The security rules of docs/BUILD.md as tests on My Year's real resolvers and its weekly sweep.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const report = vi.fn();
const ledgerFor = vi.fn();
vi.mock('../src/read', () => ({ readLedger: (...a: unknown[]) => ledgerFor(...a) }));
vi.mock('@forge/api', async (orig) => {
  const real = await orig<typeof import('@forge/api')>();
  return { ...real, privacy: { reportPersonalData: (...a: unknown[]) => report(...a) } };
});

import { handler } from '../src/resolvers';
import { saveSectionAction, checkMyDraft, myLedger, myCounts, myForgottenWork } from '../src/actions';
import { weeklyReport } from '../src/weekly';
import { heldAccounts } from '../src/store';
import { selftestAllowed } from '../src/selftest-auth';
import * as jira from '../src/jira';

const call = (functionKey: string, payload: object = {}, accountId = 'me-1') => handler({ call: { functionKey, payload }, context: {} } as any, { principal: { accountId } } as any);

beforeEach(() => {
  mem.clear();
  report.mockReset();
});

describe('rule 4: a draft belongs to its owner', () => {
  it('saves under the caller, whatever account the payload names', async () => {
    await call('saveDraft', { sections: { achievements: 'mine [PG-1].' }, accountId: 'victim', person: 'victim' }, 'me-1');
    expect(mem.get('draft:me-1')).toBeTruthy();
    expect(mem.get('draft:victim')).toBeUndefined();
  });
  it('start returns only the caller\'s own draft', async () => {
    mem.set('draft:other-9', { sections: { achievements: 'secret' } });
    mem.set('draft:me-1', { sections: { achievements: 'mine' } });
    const out: any = await call('start', { accountId: 'other-9' }, 'me-1');
    expect(JSON.stringify(out)).toContain('mine');
    expect(JSON.stringify(out)).not.toContain('secret');
  });
  it('deleting erases the caller\'s draft and no other', async () => {
    mem.set('draft:me-1', { sections: { a: 'x' } });
    mem.set('draft:other-9', { sections: { a: 'y' } });
    await call('deleteDraft', { accountId: 'other-9' }, 'me-1');
    expect(mem.get('draft:me-1')).toBeUndefined();
    expect(mem.get('draft:other-9')).toBeTruthy();
  });
  it('refuses a call with no signed in person', async () => {
    await expect(handler({ call: { functionKey: 'start', payload: {} }, context: {} } as any, {} as any)).rejects.toThrow('Sign in');
  });
});

describe('the weekly report and the year long erase', () => {
  it('reports every account, erases the closed ones and the unused ones, and keeps the rest', async () => {
    const day = (n: number) => new Date(Date.now() - n * 86400000).toISOString();
    mem.set('accounts', [{ id: 'live', lastOpened: day(3) }, { id: 'gone', lastOpened: day(3) }, { id: 'old', lastOpened: day(400) }]);
    for (const id of ['live', 'gone', 'old']) mem.set(`draft:${id}`, { sections: {} });
    report.mockResolvedValue([{ accountId: 'gone', status: 'closed' }]);
    await weeklyReport();
    expect(report).toHaveBeenCalledTimes(1);
    expect((report.mock.calls[0][0] as any[]).map((a) => a.accountId)).toEqual(['live', 'gone', 'old']);
    expect(mem.get('draft:live')).toBeTruthy();
    expect(mem.get('draft:gone')).toBeUndefined();
    expect(mem.get('draft:old')).toBeUndefined();
    expect((mem.get('accounts') as any[]).map((a) => a.id)).toEqual(['live']);
  });
  it('sends at most 90 accounts in one report', async () => {
    mem.set('accounts', Array.from({ length: 200 }, (_, i) => ({ id: `u${i}`, lastOpened: new Date().toISOString() })));
    report.mockResolvedValue([]);
    await weeklyReport();
    expect(report).toHaveBeenCalledTimes(3);
    expect((report.mock.calls[0][0] as any[]).length).toBe(90);
    expect((report.mock.calls[2][0] as any[]).length).toBe(20);
  });
  it('does nothing when no account holds data', async () => {
    await weeklyReport();
    expect(report).not.toHaveBeenCalled();
  });
  it('saving a draft records the account, so the report lists it', async () => {
    await call('saveDraft', { sections: { achievements: 'x' } }, 'me-2');
    expect((await heldAccounts()).map((a) => a.id)).toEqual(['me-2']);
  });
});

describe('rules 1 and 2: the self test and the way a call runs', () => {
  it('the committed manifest has no web trigger, no self test, and asks for no scope it does not use', () => {
    const m = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    expect(m).not.toMatch(/webtrigger:|selftest/i);
    expect(m).not.toMatch(/read:jira-user/);
    expect(m).toMatch(/report:personal-data/);
  });
  it('the gate needs the secret in a header', () => {
    const secret = 'a-long-random-secret-value-1234';
    expect(selftestAllowed({ 'x-selftest-key': [secret] }, secret)).toBe(true);
    expect(selftestAllowed({}, secret)).toBe(false);
    expect(selftestAllowed({ 'x-selftest-key': ['nope'] }, secret)).toBe(false);
    expect(selftestAllowed({ 'x-selftest-key': [secret] }, undefined)).toBe(false);
  });
  it('the self test reads no other person\'s work', () => {
    const src = readFileSync(new URL('../src/selftest.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/readLedger|reporter|runAsApp|queryParameters|\.stack/);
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

describe('the Rovo actions: the person is the caller, the check is code, a refusal changes nothing', () => {
  const ctx = (id: string) => ({ principal: { accountId: id } });
  beforeEach(async () => {
    const { sampleYear } = await import('@cg/engine-my-year');
    ledgerFor.mockReset();
    ledgerFor.mockImplementation(async (person: string) => ({ ledger: { ...sampleYear().ledger, person }, notes: { couldNotRead: [], ms: 1 } }));
  });
  it('every action refuses when no person is signed in', async () => {
    for (const fn of [saveSectionAction, checkMyDraft, myLedger, myCounts, myForgottenWork]) expect(await fn({ text: 'x [SAM-101].', section: 'achievements' }, {})).toMatch(/^(Not saved|Could not answer)\. No signed in person/);
    expect(ledgerFor).not.toHaveBeenCalled();
  });
  it('reads the ledger of the caller, whatever account an input names', async () => {
    await myLedger({ accountId: 'victim', person: 'victim', period: 'year' }, ctx('me-1'));
    expect(ledgerFor.mock.calls[0][0]).toBe('me-1');
  });
  it('save-section saves a text that passes, under the caller', async () => {
    const out = await saveSectionAction({ section: 'achievements', text: 'I delivered the billing export rewrite [SAM-101].' }, ctx('me-1'));
    expect(out).toMatch(/^Saved\./);
    expect((mem.get('draft:me-1') as any).sections.achievements).toContain('SAM-101');
    expect(mem.get('draft:victim')).toBeUndefined();
  });
  it('save-section refuses a sentence with no proof, a foreign mark and a wrong number, and changes nothing', async () => {
    mem.set('draft:me-1', { sections: { achievements: 'Old text [SAM-101].' } });
    for (const text of ['I led the rewrite.', 'I led it [PG-999].', 'I gave 14 reviews [SAM-101].']) {
      const out = await saveSectionAction({ section: 'achievements', text }, ctx('me-1'));
      expect(out, text).toMatch(/^Not saved\./);
      expect(out, text).toMatch(/Nothing was changed\.$/);
    }
    expect((mem.get('draft:me-1') as any).sections.achievements).toBe('Old text [SAM-101].');
  });
  it('check-my-draft saves nothing', async () => {
    const out = JSON.parse(await checkMyDraft({ text: 'I led it alone.', section: 'achievements' }, ctx('me-1')));
    expect(out.ok).toBe(false);
    expect(mem.get('draft:me-1')).toBeUndefined();
  });
  it('keeps a copy of the counts for ten minutes only, under the caller\'s key', async () => {
    await myCounts({ period: 'year' }, ctx('me-1'));
    await myCounts({ period: 'year' }, ctx('me-1'));
    expect(ledgerFor).toHaveBeenCalledTimes(1); // the second answer came from the copy
    const c = mem.get('cache:me-1') as { at: number };
    c.at = Date.now() - 11 * 60000;
    await myCounts({ period: 'year' }, ctx('me-1'));
    expect(ledgerFor).toHaveBeenCalledTimes(2);
    expect(mem.get('cache:me-2')).toBeUndefined();
  });
  it('another person never gets the copy of this person', async () => {
    await myCounts({ period: 'year' }, ctx('me-1'));
    await myCounts({ period: 'year' }, ctx('me-2'));
    expect(ledgerFor).toHaveBeenCalledTimes(2);
    expect(ledgerFor.mock.calls.map((c) => c[0])).toEqual(['me-1', 'me-2']);
  });
  it('refuses after the sixth full count of a day, and says so', async () => {
    const { MAX_RUNS_PER_DAY } = await import('../src/store');
    let last = '';
    for (let i = 0; i < MAX_RUNS_PER_DAY + 1; i++) {
      mem.delete('cache:me-9');
      last = await myCounts({ period: 'year' }, ctx('me-9'));
    }
    expect(last).toMatch(/^Could not answer\. You used your 6 full counts for today/);
  });
  it('the weekly sweep erases the copy and the setting of a closed account', async () => {
    mem.set('accounts', [{ id: 'gone', lastOpened: new Date().toISOString() }]);
    mem.set('cache:gone', { at: 1, kind: 'year', ledger: {} });
    mem.set('presentation:gone', true);
    mem.set('draft:gone', { sections: {} });
    report.mockResolvedValue([{ accountId: 'gone', status: 'closed' }]);
    await weeklyReport();
    expect(mem.get('cache:gone')).toBeUndefined();
    expect(mem.get('presentation:gone')).toBeUndefined();
    expect(mem.get('draft:gone')).toBeUndefined();
  });
  it('presentation view is the person\'s own setting and changes nobody else\'s', async () => {
    await call('setPresentation', { on: true }, 'me-1');
    expect(((await call('start', {}, 'me-1')) as any).presentation).toBe(true);
    expect(((await call('start', {}, 'me-2')) as any).presentation).toBe(false);
  });
});
