// Fair Count's Rovo actions and MCP tools: every number comes from the code's stored count. A refusal starts "Not saved.".
import { beforeEach, describe, expect, it } from 'vitest';
import * as A from '../server/rovo';
import { buildTable, cellKey, type CountTable, type SignalBook } from '@cg/engine-fair-count';
import { sampleTickets } from '@cg/engine-fair-count/fixtures';

let table: CountTable | null;
let book: SignalBook;
let comments: string[];
const labels = new Map<string, string[]>();
const deps: A.Deps = {
  canSee: async (p) => p === 'FPASS',
  canEdit: async (p) => p === 'FPASS',
  counted: async () => (table ? { table, countedAt: '2026-12-15T09:00:00Z', floor: 3, kindPrefix: 'kind-', rowField: 'fixVersion' } : null),
  book: async () => book,
  addComment: async (key, text) => { comments.push(`${key}: ${text}`); },
  labelsOf: async (k) => labels.get(k) ?? null,
  addLabels: async (k, add) => { labels.set(k, [...(labels.get(k) ?? []), ...add]); },
  summaries: async () => [],
  search: async (jql) => (jql.includes('fixVersion = "5.2"') && jql.includes('labels = "kind-login-loop"') ? ['FPASS-1', 'FPASS-2'] : []),
};
beforeEach(() => { table = buildTable(sampleTickets()); book = {}; comments = []; labels.clear(); labels.set('FPASS-7', ['bug']); });

describe('get_share: the code\'s numbers only', () => {
  it('5.2 login loop', async () => {
    const r = JSON.parse(await A.getShare(deps, { projectKey: 'FPASS', release: '5.2', kind: 'login loop' }));
    expect(r.line).toContain('19 of 64 tickets in 5.2 are login loop');
    expect(r.ratio).toBe(4.11);
    expect(r.overItsShare).toBe(true);
    expect(r.countedAt).toBe('2026-12-15T09:00:00Z');
  });
  it('an unknown release or kind names what there is', async () => {
    expect(await A.getShare(deps, { projectKey: 'FPASS', release: '9.9', kind: 'login loop' })).toContain('5.2');
    expect(await A.getShare(deps, { projectKey: 'FPASS', release: '5.2', kind: 'nothing' })).toContain('login loop');
  });
  it('a project that was never counted says so, with no number', async () => {
    table = null;
    const r = await A.getShare(deps, { projectKey: 'FPASS', release: '5.2', kind: 'login loop' });
    expect(r).toBe('Fair Count has not counted anything in FPASS yet. Open Fair Count there and count, or load the sample.');
  });
  it('a project the person cannot see', async () => expect(await A.getShare(deps, { projectKey: 'SECRET', release: '5.2', kind: 'x' })).toContain('cannot see'));
});

describe('write_signal_note', () => {
  const ask = (text: string) => A.writeSignalNote(deps, { projectKey: 'FPASS', release: '5.2', kind: 'login loop', text });
  it('refuses "5 times": the cell says 4.1', async () => {
    book = { [cellKey('5.2', 'login loop')]: { state: 'new', since: 'x', workItem: 'FPASS-40' } as never };
    const r = await ask('Login loop is 5 times its share in 5.2.');
    expect(r).toMatch(/^Not saved\./);
    expect(r).toContain('5');
    expect(comments).toEqual([]);
  });
  it('writes the note as a comment on the cell\'s work item', async () => {
    book = { [cellKey('5.2', 'login loop')]: { state: 'new', since: 'x', workItem: 'FPASS-40' } as never };
    expect(await ask('19 of 64 tickets in 5.2 are login loop, 4.1 times its share.')).toMatch(/^Saved\./);
    expect(comments[0]).toContain('FPASS-40: 19 of 64');
  });
  it('with no work item for the cell, nothing is written', async () => {
    const r = await ask('19 of 64 tickets.');
    expect(r).toContain('Open the work item');
    expect(comments).toEqual([]);
  });
  it('needs the right to edit', async () => {
    book = { [cellKey('5.2', 'login loop')]: { state: 'new', since: 'x', workItem: 'FPASS-40' } as never };
    const r = await A.writeSignalNote({ ...deps, canEdit: async () => false }, { projectKey: 'FPASS', release: '5.2', kind: 'login loop', text: '19 of 64.' });
    expect(r).toMatch(/^Not saved\./);
  });
});

describe('propose_kind', () => {
  it('refuses a kind that is not in the list', async () => {
    const r = await A.proposeKind(deps, { projectKey: 'FPASS', issueKey: 'FPASS-7', kind: 'gremlins' });
    expect(r).toMatch(/^Not saved\./);
    expect(r).toContain('gremlins');
    expect(labels.get('FPASS-7')).toEqual(['bug']);
  });
  it('adds the kind label', async () => {
    expect(await A.proposeKind(deps, { projectKey: 'FPASS', issueKey: 'FPASS-7', kind: 'Login loop' })).toMatch(/^Saved\./);
    expect(labels.get('FPASS-7')).toEqual(['bug', 'kind-login-loop']);
  });
  it('a ticket that already has a kind is left alone', async () => {
    labels.set('FPASS-7', ['kind-crash']);
    expect(await A.proposeKind(deps, { projectKey: 'FPASS', issueKey: 'FPASS-7', kind: 'login loop' })).toContain('already');
  });
  it('refuses a ticket of another project', async () => {
    expect(await A.proposeKind(deps, { projectKey: 'FPASS', issueKey: 'OTHER-1', kind: 'login loop' })).toMatch(/^Not saved\./);
  });
});

describe('list_new_signals and the MCP tools', () => {
  it('the new signal of the sample is 5.2 login loop', async () => {
    const r = JSON.parse(await A.listNewSignals(deps, { projectKey: 'FPASS' }));
    expect(r.signals.map((s: { release: string; kind: string }) => `${s.release} ${s.kind}`)).toEqual(['5.2 login loop']);
  });
  it('signals, share_table, is_it_over_its_share, tickets_behind', async () => {
    expect(JSON.parse(await A.signals(deps, { projectKey: 'FPASS' })).signals).toHaveLength(1);
    const t = JSON.parse(await A.shareTable(deps, { projectKey: 'FPASS' }));
    expect(t.releases).toEqual(['5.0', '5.1', '5.2']);
    expect(t.cells).toHaveLength(18);
    expect(JSON.parse(await A.isItOverItsShare(deps, { projectKey: 'FPASS', release: '5.1', kind: 'login loop' })).overItsShare).toBe(false);
    expect(JSON.parse(await A.ticketsBehind(deps, { projectKey: 'FPASS', release: '5.2', kind: 'login loop' })).tickets).toEqual(['FPASS-1', 'FPASS-2']);
  });
});

describe('every agent action works straight after "Load the sample"', () => {
  // "Load the sample" stores only the settings (source: sample); the count is the one built from data inside the app
  const sampleDeps: A.Deps = { ...deps, counted: async () => A.countedOf(undefined, { source: 'sample' }), search: async () => [] };
  const q = { projectKey: 'FPASS', release: '5.2', kind: 'login loop' };
  it('the reading actions give the same numbers as the screen', async () => {
    expect(JSON.parse(await A.getShare(sampleDeps, q))).toMatchObject({ ratio: 4.11, overItsShare: true });
    expect(JSON.parse(await A.isItOverItsShare(sampleDeps, q)).overItsShare).toBe(true);
    expect(JSON.parse(await A.listNewSignals(sampleDeps, q)).signals).toHaveLength(1);
    expect(JSON.parse(await A.signals(sampleDeps, q)).signals).toHaveLength(1);
    expect(JSON.parse(await A.shareTable(sampleDeps, q)).cells).toHaveLength(18);
    expect(await A.ticketsBehind(sampleDeps, q)).toContain('data inside the app');
  });
  it('the writing actions answer with what to do, not "nothing was counted"', async () => {
    const note = await A.writeSignalNote(sampleDeps, { ...q, text: '19 of 64 tickets.' });
    expect(note).toContain('work item');
    expect(note).not.toContain('not counted');
    expect(await A.proposeKind(sampleDeps, { projectKey: 'FPASS', issueKey: 'FPASS-7', kind: 'login loop' })).toMatch(/^Saved\./);
  });
  it('a project that was never started still says nothing was counted', () => {
    expect(A.countedOf(undefined, {})).toBeNull();
    expect(A.countedOf(undefined, { source: 'jira' })).toBeNull();
  });
});

describe('a note may not contradict the verdict', () => {
  const book52 = { [cellKey('5.2', 'login loop')]: { state: 'new', since: 'x', workItem: 'FPASS-40' } } as never;
  const note = async (release: string, text: string) => {
    book = release === '5.2' ? book52 : ({ [cellKey(release, 'login loop')]: { state: 'new', since: 'x', workItem: 'FPASS-41' } } as never);
    return A.writeSignalNote(deps, { projectKey: 'FPASS', release, kind: 'login loop', text });
  };
  it.each(['Login loop is not worse in 5.2. Nothing to do here.', '5.2 is within its share for login loop, close this.', 'Four times as many users are locked out, roll back now.', 'It is just bigger, no problem.'])('above its fair share: refuses "%s"', async (text) => {
    expect(await note('5.2', text)).toMatch(/^Not saved\./);
    expect(comments).toEqual([]);
  });
  it.each(['5.1 is above its fair share for login loop.', '5.1 is worse for login loop.'])('not over: refuses "%s"', async (text) => {
    expect(await note('5.1', text)).toMatch(/^Not saved\./);
  });
  it('a true note passes, also when it names another release', async () => {
    expect(await note('5.1', '5.1 is not worse for login loop: ratio 0.8.')).toMatch(/^Saved\./);
    expect(await note('5.2', '19 of 64 tickets in 5.2 are login loop, above its fair share. 5.1 has more tickets.')).toMatch(/^Saved\./);
  });
  it('a work item of another project is never written to', async () => {
    book = { [cellKey('5.2', 'login loop')]: { state: 'new', since: 'x', workItem: 'HR-5' } } as never;
    const r = await A.writeSignalNote(deps, { projectKey: 'FPASS', release: '5.2', kind: 'login loop', text: '19 of 64.' });
    expect(r).toMatch(/^Not saved\./);
    expect(comments).toEqual([]);
  });
});
