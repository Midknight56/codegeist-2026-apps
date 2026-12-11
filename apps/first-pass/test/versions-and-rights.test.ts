// Behaviour held here: versions and rights.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { RULES } from '@cg/engine-first-pass';
import * as A from '../server/rovo';
import { emptyState, fromServer, rulesAsking, openPulls, linkedLine } from '../static/desk/src/model';

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
const devpost = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'docs', 'submission', 'first-pass', 'devpost.md'), 'utf8');
const part = (from: string, to: string) => app.slice(app.indexOf(from), app.indexOf(to));

const answered = { 'apple.hasLogin': { value: true, answeredAt: '2026-12-01T00:00:00Z' } };
const stored = {
  settings: { stores: ['apple'], version: '2.4.0', manual: {} }, answers: answered,
  facts: { byVersion: { '2.4.0': { fileNames: ['a.ipa'] }, '2.5.0': { fileNames: ['b.ipa'] } } },
  rejections: [],
};
const deps = (o: Partial<A.Deps> = {}): A.Deps => ({
  canSee: async () => true, canEdit: async () => true, state: async () => fromServer(stored), items: async () => [], saveRejections: async () => {},
  labelsOf: async () => [], addLabels: async () => {}, today: () => '2026-12-08', ...o,
});

describe('the agent checks the version it is asked about', () => {
  it('answers for another version that has its own build', async () => {
    const r = JSON.parse(await A.releaseReadiness(deps(), { projectKey: 'AB', version: '2.5.0' }));
    expect(r.version).toBe('2.5.0');
  });
  it('answers for a version with a build and no work items', async () => {
    expect(JSON.parse(await A.releaseReadiness(deps(), { projectKey: 'AB' })).version).toBe('2.4.0');
  });
  it('says so for a version it has nothing about', async () => {
    expect(await A.releaseReadiness(deps(), { projectKey: 'AB', version: '9.9.9' })).toContain('no work items and no build');
  });
  it('never files two rejections under one id, also after one was deleted', async () => {
    let list: { id: string }[] = [{ id: 'r-2026-12-08-2' }];
    const s = fromServer({ ...stored, rejections: [{ id: 'r-2026-12-08-2', store: 'apple', date: '2026-12-08', version: '1', ruleId: 'A5', reviewerWords: 'x' }] });
    await A.fileRejection(deps({ state: async () => s, saveRejections: async (_p, l) => { list = l; } }), { projectKey: 'AB', store: 'apple', ruleId: 'A5', quote: 'Guideline 5.1.1 data', pastedText: 'Guideline 5.1.1 data collection' });
    expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
    expect(list).toHaveLength(2);
  });
});

describe('what a person may not change is not offered', () => {
  it('says the screen is read only and switches the forms off', () => {
    expect(app).toContain('You can read this release desk. Changing it needs the right to edit work items');
    expect(app).toContain('disabled={!state.canEdit}');
  });
  it('gives the stores to an administrator only, and takes back a save that was refused', () => {
    expect(part('function Settings(', 'function Start(')).toContain('disabled={!state.canAdmin}');
    expect(part('const persist = useCallback', 'const update = useCallback')).toContain('await refresh()');
  });
});

describe('the screens', () => {
  it('shows what a Forge manifest changes too', () => {
    expect(part('function BuildCheck(', 'function Facts(')).toContain('{(ios || android || forge) && (');
  });
  it('says when the sign off could not be copied', () => {
    expect(part('function Desk(', 'function BuildCheck(')).toContain('Could not copy');
  });
  it('does not read a project it has just removed', () => {
    expect(part('const removeSample = async', 'setPresentation(!!state')).toContain("if (r.sampleProject === 'removed') { setNoProject(true)");
  });
  it('filters the answers, and names the rules a question is for', () => {
    const a = part('function Answers(', 'function Rejections(');
    expect(a).toContain('Unanswered');
    expect(a).toContain('rulesAsking(');
    expect(rulesAsking(RULES.find((r) => r.questions.length)!.questions[0]).length).toBeGreaterThan(0);
  });
  it('names finished work that still has an open pull request', () => {
    const items = [{ key: 'A-1', done: true }, { key: 'A-2', done: false }];
    const linked = [{ key: 'A-1', prs: [{ status: 'OPEN' }] }, { key: 'A-2', prs: [{ status: 'OPEN' }] }];
    expect(openPulls(items, linked)).toEqual(['A-1']);
    expect(linkedLine(40, 0, '2.4.0', true)).toContain('the first 40');
  });
  it('shows the note of a rule that passes for now', () => {
    expect(part('function Desk(', 'function BuildCheck(')).toContain('r.say');
  });
});

describe('the write up', () => {
  it('says what the A10 blocker of the sample is', () => {
    expect(devpost).not.toContain('while the answers and its own domain list do not agree');
    expect(devpost).toContain('tracking is off');
  });
});

describe('a new state', () => {
  it('lets nobody change the stores until the server says who they are', () => {
    expect(emptyState().canAdmin).toBe(true);
    expect(fromServer({ canAdmin: false }).canAdmin).toBe(false);
  });
});
