// Numbers, lines and bullets, and the edges of the period.
import { describe, expect, it } from 'vitest';
import {
  buildLedger, checkSection, splitSentences, daysInProgress, forgottenWork, draftMarks, planReads, COMMENT_READ_CAP, parseComments, parseSearch,
  parseGraph, sampleYear, DEFAULT_TEMPLATE, jqlTouched, parseWorklogs, parsePages, type SearchIssue, type History, type Ledger, type Draft,
} from '../src/index';
import { ME, OTHER, commentsAnswer } from './recorded';
import { withGraph } from './with-graph';

const P = { start: '2026-01-01', end: '2026-12-06' };
const sam = withGraph(sampleYear());
const work = DEFAULT_TEMPLATE.find((s) => s.id === 'achievements')!;
const reflection = DEFAULT_TEMPLATE.find((s) => s.id === 'strengths')!;
const issue = (over: Partial<SearchIssue> = {}): SearchIssue => ({ id: '1', key: 'PG-1', summary: 'x', created: '2026-01-02T09:00:00.000+0000', resolved: null, status: 'To Do', assignee: ME, reporter: ME, project: 'PG', type: 'Task', ...over });
const hist = (created: string, author: string, items: History['items']): History => ({ created, author, items });
const base = (over: Record<string, unknown> = {}) => ({
  person: ME, period: P, inProgressStatuses: ['In Progress'], finished: [] as SearchIssue[], given: [] as SearchIssue[], reported: [] as SearchIssue[], touched: [] as SearchIssue[],
  histories: {} as Record<string, History[]>, commentDates: {} as Record<string, string[]>, worklogs: {}, pagesWritten: [], pagesImproved: [], graph: undefined, ...over,
});

describe('each number is tied to what it counts', () => {
  const ok = (t: string) => checkSection(t, work, sam.ledger);
  it('allows a number that matches its own noun', () => {
    for (const t of [
      'I worked on 18 pull requests [SAM-101].', 'I finished 143 things [SAM-101].', 'I wrote 9 pages [SAM-101].', 'I improved 14 pages [SAM-101].',
      'I logged 214.5 hours [SAM-101].', 'It took 41 days [SAM-101].', 'In 2026 I finished 143 things [SAM-101].', 'On 3 Mar 2026 I finished 143 things [SAM-101].',
      'I joined 2 teams [SAM-101].', 'I helped on 22 work items [SAM-101].',
    ]) expect(ok(t).ok, t).toBe(true);
  });
  it('refuses a number that belongs to another count', () => {
    for (const t of [
      'I gave 14 reviews [SAM-101].', 'I gave 143 reviews [SAM-101].', 'I saved 2026 hours [SAM-101].', 'I cut latency by 41% [SAM-101].',
      'I finished 2 million things [SAM-101].', 'It took 26 days [SAM-101].', 'I led a team of 5 engineers [SAM-101].', 'I finished 14 things [SAM-101].',
      'I finished 143 percent more things [SAM-101].', 'I finished 12k things [SAM-101].',
    ]) {
      const r = ok(t);
      expect(r.ok, t).toBe(false);
      expect(r.failures[0].reason, t).toMatch(/is not a count in your ledger/);
    }
  });
  it('does not take a number glued to a letter or an ordinal for a count', () => {
    expect(ok('In Q3 I finished the 2nd rewrite [SAM-101].').ok).toBe(true);
  });
});

describe('lines and bullets are sentences', () => {
  it('splits on line breaks, bullets and a missing space', () => {
    expect(splitSentences('I led the billing rewrite\nI fixed login [PG-1].')).toEqual(['I led the billing rewrite', 'I fixed login [PG-1].']);
    expect(splitSentences('- Led billing rewrite\n- Fixed login [PG-1]')).toEqual(['Led billing rewrite', 'Fixed login [PG-1]']);
    expect(splitSentences('I led the billing rewrite.I fixed login [PG-1].')).toEqual(['I led the billing rewrite.', 'I fixed login [PG-1].']);
  });
  it('refuses an unproved line that sits beside a proved one', () => {
    const r = checkSection('I led the billing rewrite\nI fixed login [SAM-101].', work, sam.ledger);
    expect(r.ok).toBe(false);
    expect(r.failures[0]).toEqual({ sentence: 'I led the billing rewrite', reason: 'It has no proof mark' });
    expect(checkSection('- Led billing rewrite\n- Fixed login [SAM-101]', work, sam.ledger).failures).toHaveLength(1);
  });
});

describe('the edges of the period', () => {
  const hs = [hist('2026-12-06T12:00:00.000+0000', ME, [{ field: 'status', fromString: 'To Do', toString: 'In Progress' }])];
  it('counts the whole last day of the period', () => {
    expect(daysInProgress(issue(), hs, ME, ['In Progress'], P).days).toBeCloseTo(0.5, 2);
  });
  it('does not count time after the period for work that finished later', () => {
    const jan = { start: '2026-01-01', end: '2026-01-31' };
    const h = [hist('2026-01-10T00:00:00.000+0000', ME, [{ field: 'status', fromString: 'To Do', toString: 'In Progress' }]), hist('2026-02-10T00:00:00.000+0000', ME, [{ field: 'status', fromString: 'In Progress', toString: 'Done' }])];
    expect(daysInProgress(issue({ resolved: '2026-02-10', status: 'Done' }), h, ME, ['In Progress'], jan).days).toBeCloseTo(22, 2);
  });
  it('does not count time before the period', () => {
    const h = [hist('2025-12-20T00:00:00.000+0000', ME, [{ field: 'status', fromString: 'To Do', toString: 'In Progress' }]), hist('2026-01-05T00:00:00.000+0000', ME, [{ field: 'status', fromString: 'In Progress', toString: 'Done' }])];
    expect(daysInProgress(issue({ created: '2025-12-01T00:00:00.000+0000', resolved: '2026-01-05', status: 'Done' }), h, ME, ['In Progress'], P).days).toBeCloseTo(4, 2);
  });
});

describe('work updated after the period is not in it', () => {
  it('asks updatedBy up to the last day, not one day more', () => {
    expect(jqlTouched(ME, P)).toContain('"2026-12-06")');
  });
  it('leaves out touched work made after the period ended', () => {
    const late = issue({ key: 'PG-77', id: '77', created: '2026-12-09T09:00:00.000+0000' });
    const l = buildLedger(base({ touched: [late, issue()] }));
    expect(l.items.find((i) => i.id === 'PG-77')).toBeUndefined();
    expect(l.counts.touched).toBe(1);
  });
});

describe('the graph rows must be in the period, and have a parser', () => {
  const answer = {
    reviews: { edges: [{ node: { id: 'pr-1', title: 'Review of the export change', createdAt: '2026-02-03T10:00:00.000Z' } }, { node: { id: 'pr-2', title: 'Old review', createdAt: '2025-11-03T10:00:00.000Z' } }] },
    goals: { edges: [{ node: { id: 'g-1', name: 'Cut billing errors', createdAt: '2026-03-01T00:00:00.000Z' } }, { node: { id: 'g-2', name: 'A goal from last year', createdAt: '2025-01-01T00:00:00.000Z' } }] },
    teams: { edges: [{ node: { id: 't-1', displayName: 'Payments' } }, { node: { id: 't-2', displayName: 'Platform' } }] },
  };
  it('reads the three curated answers', () => {
    const g = parseGraph(answer);
    expect(g.reviews).toEqual([{ id: 'graph:pr-1', title: 'Review of the export change', date: '2026-02-03' }, { id: 'graph:pr-2', title: 'Old review', date: '2025-11-03' }]);
    expect(g.goals?.map((x) => x.id)).toEqual(['graph:g-1', 'graph:g-2']);
    expect(g.teams).toEqual(['Payments', 'Platform']);
  });
  it('reads an empty answer as nothing, so the ledger says it could not read', () => {
    const g = parseGraph({ reviews: { edges: [] }, goals: { edges: [] }, teams: { edges: [] } });
    expect(buildLedger(base({ graph: g })).couldNotRead).toHaveLength(1);
  });
  it('keeps only the rows inside the period, and a goal set before it', () => {
    const l = buildLedger(base({ graph: parseGraph(answer) }));
    expect(l.items.filter((i) => i.source === 'graph').map((i) => i.id).sort()).toEqual(['graph:g-1', 'graph:g-2', 'graph:pr-1', 'graph:team:Payments', 'graph:team:Platform']);
    expect(l.counts.reviews).toBe(1);
    expect(l.counts.goals).toBe(2);
    expect(checkSection('I reviewed the export change [graph:pr-2].', work, l).ok).toBe(false);
  });
});

describe('only sentences that pass count as named', () => {
  const ledger = sam.ledger;
  const draft = (text: string, id = 'achievements'): Draft => ({ sections: { [id]: text } });
  it('does not count a sentence with a wrong number', () => {
    expect(draftMarks(draft('I finished 999 things [SAM-101].'), DEFAULT_TEMPLATE, ledger).size).toBe(0);
  });
  it('does not count a sentence that mixes a good mark and a bad one', () => {
    expect(draftMarks(draft('I did it [SAM-101, PG-999].'), DEFAULT_TEMPLATE, ledger).size).toBe(0);
  });
  it('counts a sentence that passes', () => {
    expect([...draftMarks(draft('I did it [SAM-101].'), DEFAULT_TEMPLATE, ledger)]).toEqual(['SAM-101']);
  });
  it('ignores text under a section that is not in the form', () => {
    expect(draftMarks(draft('I did it [SAM-101].', 'old-section'), DEFAULT_TEMPLATE, ledger).size).toBe(0);
  });
  it('a refused sentence leaves the largest item marked missing', () => {
    const f = forgottenWork(ledger, draftMarks(draft('I finished 999 things [SAM-101].'), DEFAULT_TEMPLATE, ledger));
    expect(f.largest[0].item.id).toBe('SAM-101');
    expect(f.largest[0].inDraft).toBe(false);
  });
});

describe('rules that were not tested', () => {
  const hs = [hist('2026-03-01T10:00:00.000+0000', ME, [{ field: 'status', fromString: 'To Do', toString: 'In Progress' }]), hist('2026-03-04T10:00:00.000+0000', ME, [{ field: 'status', fromString: 'In Progress', toString: 'Done' }]), hist('2026-03-05T10:00:00.000+0000', OTHER, [{ field: 'status', fromString: 'Done', toString: 'Closed' }]), hist('2027-01-05T10:00:00.000+0000', ME, [{ field: 'status', fromString: 'Closed', toString: 'Reopened' }])];
  it('counts the status changes I made, in the period only', () => {
    const l = buildLedger(base({ finished: [issue({ resolved: '2026-03-04', status: 'Done' })], histories: { '1': hs } }));
    expect(l.counts.steps).toBe(2);
  });
  it('gives the named count of each month', () => {
    const l = sam.ledger;
    const f = forgottenWork(l, new Set(['SAM-106', 'SAM-107']));
    expect(f.byMonth.find((m) => m.month === '2026-06')!.named).toBe(1);
    expect(f.byMonth.find((m) => m.month === '2026-07')!.named).toBe(1);
    expect(f.byMonth.reduce((a, m) => a + m.named, 0)).toBe(2);
  });
  it('a comment of mine on work assigned to me is not help', () => {
    const mine = issue({ key: 'PG-5', id: '5', assignee: ME });
    const l = buildLedger(base({ touched: [mine], commentDates: { 'PG-5': ['2026-04-02'] } }));
    expect(l.counts.helped).toBe(0);
    expect(l.counts.touched).toBe(1);
  });
  it('drops comments and worklogs outside the period, before and after', () => {
    const answer = { comments: [{ author: { accountId: ME }, created: '2025-12-31T23:00:00.000+0000' }, { author: { accountId: ME }, created: '2026-12-07T01:00:00.000+0000' }, { author: { accountId: ME }, created: '2026-12-06T23:00:00.000+0000' }] };
    expect(parseComments(answer, ME, P)).toEqual(['2026-12-06']);
    const w = { worklogs: [{ author: { accountId: ME }, started: '2026-12-07T01:00:00.000+0000', timeSpentSeconds: 60 }, { author: { accountId: ME }, started: '2026-12-06T01:00:00.000+0000', timeSpentSeconds: 120 }] };
    expect(parseWorklogs(w, ME, P)).toEqual({ seconds: 120, count: 1 });
    const pages = { results: [{ content: { id: '1', title: 'a' }, createdDate: '2026-12-07T00:00:00.000Z' }] };
    const l = buildLedger(base({ pagesWritten: parsePages(pages, 'created') }));
    expect(l.counts.pagesWritten).toBe(0);
  });
  it('leaves out given, reported, and improved pages outside the period', () => {
    const before = issue({ key: 'PG-1', created: '2025-06-01T00:00:00.000+0000', resolved: null });
    const after = issue({ key: 'PG-2', id: '2', created: '2026-12-08T00:00:00.000+0000' });
    const l = buildLedger(base({ given: [before, after], reported: [before, after] }));
    expect(l.counts.reported).toBe(0);
    expect(l.items.find((i) => i.id === 'PG-2')).toBeUndefined();
  });
  it('the comment on a changed answer is still mine (the cap says shared)', () => {
    expect(parseComments(commentsAnswer(ME), ME, P)).toHaveLength(1);
  });
});

describe('the sample counts are the rows of the ledger', () => {
  it('has a row for every count of an item kind', () => {
    const l = sam.ledger;
    const rows = (k: string) => l.items.filter((i) => i.kinds.includes(k as any)).length;
    expect(l.counts.finished).toBe(rows('finished'));
    expect(l.counts.given).toBe(rows('given'));
    expect(l.counts.reported).toBe(rows('reported'));
    expect(l.counts.touched).toBe(rows('touched'));
    expect(l.counts.helped).toBe(rows('helped'));
    expect(l.counts.loggedItems).toBe(rows('logged'));
    expect(l.counts.pagesWritten).toBe(rows('page-written'));
    expect(l.counts.pagesImproved).toBe(rows('page-improved'));
    expect(l.counts.reviews).toBe(rows('review'));
    expect(l.counts.goals).toBe(rows('goal'));
    expect(l.counts.teams).toBe(rows('team'));
    expect(l.counts.finished).toBe(143);
  });
});

describe('ledger integrity', () => {
  it('a given item resolved after the period gets a date inside the period', () => {
    const it = issue({ key: 'PG-3', id: '3', created: '2026-05-01T00:00:00.000+0000', resolved: '2027-02-01' });
    const l = buildLedger(base({ given: [it] }));
    expect(l.items.find((i) => i.id === 'PG-3')!.date).toBe('2026-05-01');
  });
  it('a reported item is only mine when I am the reporter', () => {
    const l = buildLedger(base({ reported: [issue({ key: 'PG-4', id: '4', reporter: OTHER })] }));
    expect(l.counts.reported).toBe(0);
  });
  it('a help item takes the day of my comment', () => {
    const other = issue({ key: 'PG-6', id: '6', assignee: OTHER, created: '2026-01-02T09:00:00.000+0000' });
    const l = buildLedger(base({ touched: [other], commentDates: { 'PG-6': ['2026-04-02'] } }));
    expect(l.items.find((i) => i.id === 'PG-6')!.date).toBe('2026-04-02');
    expect(l.counts.helped).toBe(1);
  });
  it('a comment outside the period does not make help', () => {
    const other = issue({ key: 'PG-6', id: '6', assignee: OTHER });
    const l = buildLedger(base({ touched: [other], commentDates: { 'PG-6': ['2025-04-02'] } }));
    expect(l.counts.helped).toBe(0);
  });
  // Work that was mine when someone else closed it counts too, so "somebody else's" must not be assigned to me.
  it("somebody else's work that somebody else closed is not mine; what I moved counts on that day", () => {
    const bySomeone = issue({ key: 'PG-8', id: '8', resolved: '2026-02-10', status: 'Done', assignee: OTHER });
    const byMe = issue({ key: 'PG-9', id: '9', resolved: '2026-02-10', status: 'Done' });
    const histories = {
      '8': [hist('2026-02-10T10:00:00.000+0000', OTHER, [{ field: 'status', fromString: 'In Progress', toString: 'Done' }])],
      '9': [hist('2026-02-05T10:00:00.000+0000', ME, [{ field: 'status', fromString: 'In Progress', toString: 'Done' }]), hist('2026-02-10T10:00:00.000+0000', OTHER, [{ field: 'status', fromString: 'Done', toString: 'Done' }])],
    };
    const l = buildLedger(base({ finished: [bySomeone, byMe], histories, doneStatuses: ['Done'] }));
    expect(l.items.find((i) => i.id === 'PG-8')).toBeUndefined();
    expect(l.items.find((i) => i.id === 'PG-9')!.date).toBe('2026-02-05');
  });
});

describe('the largest list', () => {
  it('leaves out items whose size is not known, and says so when none is known', () => {
    const l: Ledger = { ...sam.ledger, items: sam.ledger.items.map((i) => (i.id.startsWith('SAM-1') ? { ...i, size: 0, sizeKnown: false } : i)) };
    const f = forgottenWork(l, new Set());
    expect(f.largest.every((x) => x.item.sizeKnown && x.item.size > 0)).toBe(true);
    const none: Ledger = { ...sam.ledger, items: sam.ledger.items.map((i) => ({ ...i, size: 0, sizeKnown: false })) };
    expect(forgottenWork(none, new Set()).line).toContain('No size is known, so the oldest come first.');
  });
  it('a team mark does not set the month of the recency line', () => {
    const f = forgottenWork(sam.ledger, new Set(['SAM-106', 'graph:team:Payments']));
    expect(f.line).toContain('from before June');
  });
});

describe('story points', () => {
  it('reads the points of a work item from the field the site uses', () => {
    const items = parseSearch({ issues: [{ id: '1', key: 'PG-1', fields: { summary: 'x', created: '2026-01-01T00:00:00.000+0000', status: { name: 'Done' }, project: { key: 'PG' }, customfield_10016: 8 } }] }, 'customfield_10016');
    expect(items[0].storyPoints).toBe(8);
    expect(parseSearch({ issues: [{ id: '1', key: 'PG-1', fields: { summary: 'x', created: '', status: { name: 'Done' } } }] })[0].storyPoints).toBeNull();
  });
  it('sizes by points when the person switches', () => {
    const a = issue({ key: 'PG-1', id: '1', resolved: '2026-02-01', status: 'Done', storyPoints: 8 });
    const b = issue({ key: 'PG-2', id: '2', resolved: '2026-02-02', status: 'Done', storyPoints: null });
    const l = buildLedger(base({ finished: [a, b], sizeMode: 'points' }));
    expect(l.items.find((i) => i.id === 'PG-1')).toMatchObject({ size: 8, sizeKnown: true });
    expect(l.items.find((i) => i.id === 'PG-2')).toMatchObject({ size: 0, sizeKnown: false });
  });
});

describe('wording, the sample, the shared cap', () => {
  it('says "is" for one missing item', () => {
    const top = sam.ledger.items.filter((i) => i.kinds.includes('finished')).sort((a, b) => b.size - a.size).slice(0, 10).map((i) => i.id);
    const f = forgottenWork(sam.ledger, new Set(top.filter((id) => id !== 'SAM-101')));
    expect(f.line).toBe('Your draft leaves out 1 of your 10 largest pieces of work, from before February.');
    const g = forgottenWork(sam.ledger, new Set(top.filter((id) => id !== 'SAM-110' && id !== 'SAM-107')));
    expect(g.line).toMatch(/^Your draft leaves out 2 of your 10 largest pieces of work/);
  });
  it('the sample pages have clean, different titles', () => {
    const titles = sam.ledger.items.filter((i) => i.source === 'confluence').map((i) => i.title);
    expect(titles.every((t) => t === t.trim() && t.length > 3)).toBe(true);
    expect(new Set(titles.filter((_, i) => i < 9)).size).toBe(9);
  });
  it('plans comments and worklogs against one shared budget', () => {
    const many = Array.from({ length: 700 }, (_, i) => ({ key: `PG-${i}` }));
    const c = planReads(many, 300);
    expect(c.read).toHaveLength(300);
    const w = planReads(many, COMMENT_READ_CAP - c.read.length);
    expect(w.read).toHaveLength(200);
    expect(c.read.length + w.read.length).toBe(COMMENT_READ_CAP);
    expect(planReads(many, 0).read).toHaveLength(0);
  });
});
void reflection;
