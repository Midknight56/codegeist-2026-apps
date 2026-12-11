// Work closed by someone else, the graph, numbers and open work.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildLedger, checkSection, jqlFinished, parseGraph, sampleYear } from '@cg/engine-my-year';
import { copy } from '../static/ui/src/copy';

const sam = sampleYear();
const work = sam.template[0];
const reflect = sam.template.find((s) => s.type === 'reflection')!;
const src = (f: string) => readFileSync(`apps/my-year/${f}`, 'utf8').replace(/\r\n/g, '\n');
const doc = (f: string) => readFileSync(`docs/submission/my-year/${f}`, 'utf8').replace(/\r\n/g, '\n');
const period = { start: '2026-01-01', end: '2026-12-31' };

describe('work you did and someone else closed is still yours', () => {
  const issue = (key: string, assignee: string) => ({ id: key, key, summary: key, created: '2026-02-01T00:00:00Z', resolved: '2026-03-10', status: 'Done', assignee, reporter: 'x', project: 'A', type: 'Task', storyPoints: null });
  const moved = (author: string, more: object[] = []) => [{ created: '2026-03-10T10:00:00Z', author, items: [{ field: 'status', fromString: 'In Review', toString: 'Done' }, ...more] }];
  const finished = (list: any[], histories: Record<string, any>) => buildLedger({
    person: 'me', period, inProgressStatuses: ['In Progress'], doneStatuses: ['Done'], sizeMode: 'days', finished: list, given: [], reported: [], touched: [], histories, commentDates: {}, worklogs: {}, pagesWritten: [], pagesImproved: [],
  }).items.filter((i) => i.kinds.includes('finished')).map((i) => i.id);
  it('counted when it was assigned to you at the moment it was closed', () => {
    expect(finished([issue('A-1', 'me')], { 'A-1': moved('approver') })).toEqual(['A-1']);
  });
  it('even if closing handed it to someone else in the same step', () => {
    expect(finished([issue('A-2', 'approver')], { 'A-2': moved('approver', [{ field: 'assignee', from: 'me', to: 'approver' }]) })).toEqual(['A-2']);
  });
  it('not when it was somebody else\'s', () => {
    expect(finished([issue('A-3', 'other')], { 'A-3': moved('approver') })).toEqual([]);
  });
  it('and Jira is asked for both', () => {
    const q = jqlFinished('me', period, ['Done']);
    expect(q).toContain('BY "me"');
    expect(q).toContain('OR (assignee WAS "me"');
  });
  it('the words say what "finished" means', () => {
    for (const f of ['help.md', 'help-listing.md', 'devpost.md']) expect(doc(f), f).toContain('assigned to you when it was closed');
  });
});

describe('the graph', () => {
  it('a project in the goals answer is not a goal called "A goal"', () => {
    expect(parseGraph({ goals: { edges: [{ node: {} }, { node: { id: 'g1', name: 'Cut late payments', createdAt: '2026-01-02' } }] } }).goals.map((g) => g.title)).toEqual(['Cut late payments']);
  });
  it('says when only the first were read', () => expect(src('src/graph.ts')).toContain('capped'));
});

describe('numbers', () => {
  const why = (t: string, s = work) => checkSection(t, s, sam.ledger).failures[0]?.reason ?? null;
  it('a count written in words is checked like one in figures', () => {
    expect(why('I finished twelve things [SAM-101].')).toBe('The number 12 is not a count in your ledger');
    expect(why('I finished forty three things [SAM-101].')).toBe('The number 43 is not a count in your ledger');
    expect(why('It was one of the things I am proudest of [SAM-101].')).toBeNull();
  });
  it('"10 may be enough" is a number in an opinion section too', () => expect(why('10 may be enough.', reflect)).toBe('A reflection section may not name a count'));
  it('a plan for next year may say how many', () => {
    expect(why('Next year I want to mentor 2 new starters.', reflect)).toBeNull();
    expect(why('I will take on 3 supplier reviews.', reflect)).toBeNull();
  });
  it('but never a count of work in your ledger', () => {
    expect(why('Next year I want to close 200 tickets.', reflect)).toBe('A reflection section may not name a count');
    expect(why('I mentored 2 new starters.', reflect)).toBe('A reflection section may not name a count');
  });
});

describe('open work given to you has a size too', () => {
  it('its history is read', () => expect(src('src/read.ts')).toContain('changelogs(sized, notes)'));
});

describe('the agent can send you to a page', () => {
  it('as well as to a work item', () => expect(src('src/actions.ts')).toContain('/wiki/pages/viewpage.action?pageId='));
});

describe('the screens', () => {
  const app = () => src('static/ui/src/App.tsx');
  const tabs = () => src('static/ui/src/Tabs.tsx');
  it('a source that could not be read is not shown as 0', () => expect(app()).toContain("'not read'"));
  it('the default form is called the default form', () => {
    expect(tabs()).not.toContain('data.template === DEFAULT_TEMPLATE');
    expect(tabs()).toContain("formFrom === 'default'");
  });
  it('"Add to draft" opens the section it wrote in', () => {
    expect(app()).toContain('openSection={openSection}');
    expect(tabs()).toContain('openSection ?? data.template[0].id');
  });
  it('the name is not printed twice inside Jira', () => expect(app()).toContain('framed'));
  it('days or points can be switched without starting over', () => expect(app()).toContain('Size by days'));
  it('a refused sentence shows on the export tab before anything is pressed', () => expect(tabs()).toContain('const blocked = draftText('));
  it('the month bars say their numbers', () => expect(tabs()).toContain('{m.done}</small>'));
  it('under a sentence, what it cites', () => expect(tabs()).toContain('<Cited '));
  it('the first screen has its ways in in either view', () => {
    expect(copy(true).sampleChoice?.button).toBeTruthy();
    expect(copy(true).projectChoice?.button).toBeTruthy();
    expect(copy(true).sampleBanner).toBeNull();
  });
});

describe('the write up claims only what happens', () => {
  it('a draft may be saved with refused lines; the agent and the export may not', () => {
    expect(doc('devpost.md')).not.toContain('before a sentence is saved or exported');
  });
  it('no inside talk under "What is not built"', () => expect(doc('devpost.md')).not.toContain('Marketplace copy'));
});
