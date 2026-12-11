import { describe, expect, it } from 'vitest';
import {
  periodOf, monthsOf, jqlFinished, jqlGiven, jqlReported, jqlTouched, cqlWritten, cqlImproved,
  parseSearch, parseChangelog, daysInProgress, parseComments, parseWorklogs, parsePages, planReads, COMMENT_READ_CAP,
  buildLedger, checkSection, splitSentences, marksIn, forgottenWork, draftMarks, headline,
  DEFAULT_TEMPLATE, parseTemplate, sampleYear,
} from '../src/index';
import { ME, OTHER, searchAnswer, changelogAnswer, commentsAnswer, worklogsAnswer, cqlAnswer } from './recorded';

const P = { start: '2026-01-01', end: '2026-12-06' };

describe('the period', () => {
  it('year, half, quarter and since, to the given day', () => {
    expect(periodOf('year', '2026-12-06')).toEqual({ start: '2026-01-01', end: '2026-12-06' });
    expect(periodOf('half', '2026-12-06')).toEqual({ start: '2026-07-01', end: '2026-12-06' });
    expect(periodOf('half', '2026-03-10')).toEqual({ start: '2026-01-01', end: '2026-03-10' });
    expect(periodOf('quarter', '2026-12-06')).toEqual({ start: '2026-10-01', end: '2026-12-06' });
    expect(periodOf('since', '2026-12-06', '2026-05-20')).toEqual({ start: '2026-05-20', end: '2026-12-06' });
  });
  it('lists the months', () => {
    expect(monthsOf(P)).toHaveLength(12);
    expect(monthsOf({ start: '2026-10-01', end: '2026-12-06' })).toEqual(['2026-10', '2026-11', '2026-12']);
  });
});

describe('what is asked of Jira and Confluence', () => {
  it('writes the five JQL queries and two CQL queries', () => {
    expect(jqlFinished(ME, P, ['Done', 'Closed'])).toBe('(status CHANGED TO ("Done", "Closed") BY "acc-sam" DURING ("2026-01-01", "2026-12-07")) OR (assignee WAS "acc-sam" DURING ("2026-01-01", "2026-12-07") AND status CHANGED TO ("Done", "Closed") DURING ("2026-01-01", "2026-12-07")) OR (assignee = "acc-sam" AND statusCategory = Done AND resolved >= "2026-01-01" AND resolved < "2026-12-07")');
    expect(jqlGiven(ME, P)).toBe('assignee WAS "acc-sam" DURING ("2026-01-01", "2026-12-07")');
    expect(jqlReported(ME, P)).toBe('reporter = "acc-sam" AND created >= "2026-01-01" AND created < "2026-12-07"');
    expect(jqlTouched(ME, P)).toBe('issue in updatedBy("acc-sam", "2026-01-01", "2026-12-06")');
    expect(cqlWritten(ME, P)).toBe('creator = "acc-sam" AND type = page AND created >= "2026-01-01" AND created < "2026-12-07"');
    expect(cqlImproved(ME, P)).toBe('contributor = "acc-sam" AND type = page AND lastmodified >= "2026-01-01" AND lastmodified < "2026-12-07"');
  });
  it('does not let a quote in a name break out of the query', () => {
    expect(jqlGiven('a" OR project = X OR "b', P)).not.toContain('" OR project');
    expect(jqlFinished(ME, P, ['Done" OR 1=1 OR "'])).not.toContain('" OR 1=1');
  });
});

describe('reading recorded answers', () => {
  it('reads work items', () => {
    const items = parseSearch(searchAnswer);
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ key: 'PG-1', id: '10001', assignee: ME, project: 'PG', resolved: '2026-02-10' });
    expect(items[2].resolved).toBeNull();
  });
  it('reads change history from the bulk answer', () => {
    const map = parseChangelog(changelogAnswer);
    expect(map['10001']).toHaveLength(4);
    expect(map['10002'][0].items[0].field).toBe('status');
  });
  it('reads a change time that Jira gives as a number of milliseconds, and as text', () => {
    const ms = Date.parse('2026-01-10T09:00:00.000Z');
    const map = parseChangelog({ issueChangeLogs: [{ issueId: '1', changeHistories: [{ id: '9', author: { accountId: ME }, created: ms, items: [{ field: 'status', fromString: 'To Do', toString: 'Done' }] }] }] });
    expect(map['1'][0].created).toBe('2026-01-10T09:00:00.000Z');
    expect(typeof map['1'][0].created).toBe('string');
    const text = parseChangelog({ issueChangeLogs: [{ issueId: '1', changeHistories: [{ author: { accountId: ME }, created: '2026-01-10T09:00:00.000+0000', items: [] }] }] });
    expect(text['1'][0].created).toBe('2026-01-10T09:00:00.000+0000');
  });
  it('keeps only my comments, in the period, on work not assigned to me', () => {
    const mine = parseComments(commentsAnswer(ME), ME, P);
    expect(mine).toEqual(['2026-04-02']);
    expect(parseComments(commentsAnswer(OTHER), ME, P)).toEqual([]);
  });
  it('keeps only my worklogs in the period', () => {
    const w = parseWorklogs(worklogsAnswer, ME, P);
    expect(w).toEqual({ seconds: 7200, count: 1 });
  });
  it('reads pages', () => {
    const pages = parsePages(cqlAnswer, 'created');
    expect(pages.map((p) => p.id)).toEqual(['page:81', 'page:82']);
    expect(pages[0].date).toBe('2026-02-01');
    expect(parsePages(cqlAnswer, 'modified')[1].date).toBe('2026-07-12');
  });
  it('caps comment and worklog reads at 500 and counts the rest as touched', () => {
    const many = Array.from({ length: 620 }, (_, i) => ({ key: `PG-${i}` }));
    const plan = planReads(many);
    expect(COMMENT_READ_CAP).toBe(500);
    expect(plan.read).toHaveLength(500);
    expect(plan.overCap).toHaveLength(120);
  });
});

describe('the size of an item: days in progress while assigned to the person', () => {
  const histories = parseChangelog(changelogAnswer);
  const inProgress = ['In Progress', 'Review'];
  it('counts only the time in progress and assigned to me', () => {
    const issue = parseSearch(searchAnswer)[0];
    // 10 Jan 09:00 to 20 Jan 09:00 = 10 days; 25 Jan 09:00 to 10 Feb 16:00 = 16 days and 7 hours.
    const r = daysInProgress(issue, histories['10001'], ME, inProgress, P);
    expect(r.known).toBe(true);
    expect(r.days).toBeCloseTo(10 + 16 + 7 / 24, 1);
  });
  it('counts a status that is in the list and ignores one that is not', () => {
    const issue = parseSearch(searchAnswer)[1];
    expect(daysInProgress(issue, histories['10002'], ME, inProgress, P).days).toBeCloseTo(3 + 6 / 24, 1);
    expect(daysInProgress(issue, histories['10002'], ME, ['In Progress'], P).days).toBe(0);
  });
  it('does not count time that is assigned to someone else', () => {
    const issue = parseSearch(searchAnswer)[0];
    expect(daysInProgress(issue, histories['10001'], OTHER, inProgress, P).days).toBeCloseTo(5, 1);
  });
  it('runs an open item to the end of the last day of the period', () => {
    const open = { ...parseSearch(searchAnswer)[2], assignee: ME };
    const hist = [{ created: '2026-12-01T00:00:00.000+0000', author: ME, items: [{ field: 'status', fromString: 'To Do', toString: 'In Progress' }] }];
    expect(daysInProgress(open, hist, ME, inProgress, P).days).toBeCloseTo(6, 1);
  });
  it('says the size is not known when there is no history', () => {
    const issue = parseSearch(searchAnswer)[0];
    const r = daysInProgress(issue, undefined, ME, inProgress, P);
    expect(r).toEqual({ days: 0, known: false });
  });
});

describe('the ledger', () => {
  const base = () => {
    const issues = parseSearch(searchAnswer);
    return {
      person: ME, period: P, inProgressStatuses: ['In Progress', 'Review'],
      finished: [issues[0], issues[1]], given: [issues[0], issues[1]], reported: [issues[1]], touched: [issues[0], issues[1], issues[2]],
      histories: parseChangelog(changelogAnswer),
      commentDates: { 'PG-3': ['2026-04-02'] } as Record<string, string[]>,
      worklogs: { 'PG-1': { seconds: 7200, count: 1 } } as Record<string, { seconds: number; count: number }>,
      pagesWritten: parsePages(cqlAnswer, 'created'), pagesImproved: parsePages(cqlAnswer, 'modified'),
      graph: undefined,
    };
  };
  it('merges the kinds of one item and counts every kind', () => {
    const l = buildLedger(base());
    const pg1 = l.items.find((i) => i.id === 'PG-1')!;
    expect(pg1.kinds).toEqual(expect.arrayContaining(['finished', 'given', 'touched', 'logged']));
    expect(pg1.date).toBe('2026-02-10');
    expect(l.counts).toMatchObject({ finished: 2, given: 2, reported: 1, touched: 3, helped: 1, loggedItems: 1, loggedHours: 2, pagesWritten: 2, pagesImproved: 2 });
    expect(l.items.find((i) => i.id === 'PG-3')!.kinds).toContain('helped');
    expect(l.items.find((i) => i.id === 'page:81')!.source).toBe('confluence');
  });
  it('says what it could not read when the graph gives nothing', () => {
    const l = buildLedger(base());
    expect(l.couldNotRead).toEqual([{ source: 'reviews, goals and teams', reason: 'the Teamwork Graph gave no answer', usual: true }]);
  });
  it('puts graph rows in the ledger when the graph answers', () => {
    const l = buildLedger({ ...base(), graph: { reviews: [{ id: 'graph:pr-1', title: 'Review of the export change', date: '2026-02-03' }], goals: [{ id: 'graph:g-1', title: 'Cut billing errors', date: '2026-03-01' }], teams: ['Payments'] } });
    expect(l.counts).toMatchObject({ reviews: 1, goals: 1, teams: 1 });
    expect(l.couldNotRead).toEqual([]);
  });
  it('leaves out work outside the period', () => {
    const b = base();
    const old = { ...b.finished[0], key: 'PG-9', id: '10009', resolved: '2025-11-02' };
    const l = buildLedger({ ...b, finished: [...b.finished, old] });
    expect(l.items.find((i) => i.id === 'PG-9')).toBeUndefined();
  });
  it('gives the size from the history', () => {
    const l = buildLedger(base());
    expect(l.items.find((i) => i.id === 'PG-1')!.size).toBeGreaterThan(25);
    expect(l.items.find((i) => i.id === 'PG-1')!.sizeKnown).toBe(true);
  });
});

describe('the check on each sentence', () => {
  const ledger = () => buildLedger({
    person: ME, period: P, inProgressStatuses: ['In Progress'],
    finished: parseSearch(searchAnswer).slice(0, 2), given: [], reported: [], touched: [], histories: {}, commentDates: {}, worklogs: {},
    pagesWritten: parsePages(cqlAnswer, 'created'), pagesImproved: [], graph: undefined,
  });
  const work = DEFAULT_TEMPLATE.find((s) => s.type === 'work')!;
  const reflection = DEFAULT_TEMPLATE.find((s) => s.type === 'reflection')!;

  it('splits sentences and finds their marks, with the mark at either end', () => {
    expect(splitSentences('I led the rewrite [PG-1]. I fixed login. [PG-2] Done.')).toEqual(['I led the rewrite [PG-1].', 'I fixed login. [PG-2]', 'Done.']);
    expect(marksIn('Did it [PG-1] and [page 81, PG-2].')).toEqual(['PG-1', 'page:81', 'PG-2']);
  });
  it('passes a sentence with its proof', () => {
    expect(checkSection('I finished the billing rewrite [PG-1]. I wrote the design page [page 81].', work, ledger())).toEqual({ ok: true, failures: [] });
  });
  it('refuses a sentence with no proof mark', () => {
    const r = checkSection('I led the billing rewrite.', work, ledger());
    expect(r.ok).toBe(false);
    expect(r.failures[0].reason).toBe('It has no proof mark');
  });
  it('refuses a mark that is not in the ledger', () => {
    const r = checkSection('I led the billing rewrite [PG-999].', work, ledger());
    expect(r.ok).toBe(false);
    expect(r.failures[0].reason).toBe('PG-999 is not in your ledger');
  });
  it('refuses a number the ledger does not hold, and allows one it holds', () => {
    const bad = checkSection('I finished 14 things [PG-1].', work, ledger());
    expect(bad.ok).toBe(false);
    expect(bad.failures[0].reason).toBe('The number 14 is not a count in your ledger');
    expect(checkSection('I finished 2 things [PG-1] [PG-2].', work, ledger()).ok).toBe(true);
  });
  it('does not read the digits inside a mark as a number', () => {
    expect(checkSection('Done [PG-212 ]. ', work, ledger()).failures[0].reason).toBe('PG-212 is not in your ledger');
  });
  it('lets a reflection section have no mark, but not name a count', () => {
    expect(checkSection('I am strongest at careful handovers.', reflection, ledger()).ok).toBe(true);
    const r = checkSection('I want to finish 20 things next year.', reflection, ledger());
    expect(r.ok).toBe(false);
    expect(r.failures[0].reason).toBe('A reflection section may not name a count');
  });
  it('still checks a mark inside a reflection section', () => {
    expect(checkSection('I grew a lot [PG-999].', reflection, ledger()).ok).toBe(false);
  });
  it('an empty section passes (nothing was claimed)', () => {
    expect(checkSection('   ', work, ledger()).ok).toBe(true);
  });
});

describe('the template', () => {
  it('has ten sections, with some reflection ones', () => {
    expect(DEFAULT_TEMPLATE).toHaveLength(10);
    expect(DEFAULT_TEMPLATE.filter((s) => s.type === 'reflection').map((s) => s.id)).toEqual(['strengths', 'next-goals', 'support', 'outside']);
    expect(new Set(DEFAULT_TEMPLATE.map((s) => s.id)).size).toBe(10);
  });
  it("reads a firm's own questions, one a line, with (reflection) for opinion", () => {
    const t = parseTemplate('What did you deliver?\nWhat will you do next year? (reflection)\n\n  How did you help others?  ');
    expect(t.map((s) => s.title)).toEqual(['What did you deliver?', 'What will you do next year?', 'How did you help others?']);
    expect(t.map((s) => s.type)).toEqual(['work', 'reflection', 'work']);
    expect(new Set(t.map((s) => s.id)).size).toBe(3);
  });
  it('limits the form to 30 questions', () => {
    expect(parseTemplate(Array.from({ length: 50 }, (_, i) => `Q${i}`).join('\n'))).toHaveLength(30);
  });
});

describe('forgotten work', () => {
  it('lists the 10 largest, marks each in the draft or missing, and says so in one line', () => {
    const s = sampleYear();
    const f = forgottenWork(s.ledger, draftMarks(s.draft, s.template, s.ledger));
    expect(f.largest).toHaveLength(10);
    expect(f.largest.filter((x) => !x.inDraft)).toHaveLength(5);
    expect(f.line).toBe('Your draft leaves out 5 of your 10 largest pieces of work, all from before June.');
    expect(f.byMonth).toHaveLength(12);
    expect(f.byMonth.reduce((a, m) => a + m.done, 0)).toBe(143);
  });
  it('says so when the draft names all of them', () => {
    const s = sampleYear();
    const all = new Set(s.ledger.items.filter((i) => i.kinds.includes('finished')).map((i) => i.id));
    expect(forgottenWork(s.ledger, all).line).toBe('Your draft names all of your 10 largest.');
  });
  it('works with fewer than 10 items', () => {
    const s = sampleYear();
    const few = { ...s.ledger, items: s.ledger.items.filter((i) => i.kinds.includes('finished')).slice(0, 3) };
    expect(forgottenWork(few, new Set()).largest).toHaveLength(3);
    expect(forgottenWork(few, new Set()).line).toBe('Your draft names none of your work yet.');
  });
});

describe('the sample year, section 13 of the plan', () => {
  it('has Sam Rivera with 143 finished items, and the exact headline', () => {
    const s = sampleYear();
    expect(s.person.name).toBe('Sam Rivera');
    expect(s.ledger.counts.finished).toBe(143);
    expect(headline(s.ledger, s.draft, s.template, 'year')).toBe(
      'You finished 143 things this year. Your draft leaves out 5 of your 10 largest pieces of work, all from before June.',
    );
  });
  it('has a draft that passes its own check, and a made up key that is refused', () => {
    const s = sampleYear();
    for (const sec of s.template) {
      const text = s.draft.sections[sec.id] ?? '';
      expect(checkSection(text, sec, s.ledger).ok, sec.id).toBe(true);
    }
    const r = checkSection('I led the rewrite [PG-999].', s.template[0], s.ledger);
    expect(r.failures[0].reason).toBe('PG-999 is not in your ledger');
  });
  it('is the same every time', () => {
    expect(JSON.stringify(sampleYear().ledger.items.slice(0, 5))).toBe(JSON.stringify(sampleYear().ledger.items.slice(0, 5)));
  });
  it('marks every row as a sample', () => {
    expect(sampleYear().ledger.items.every((i) => i.id.startsWith('SAM-') || i.id.startsWith('page:9') || i.id.startsWith('graph:'))).toBe(true);
  });
});
