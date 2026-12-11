// A claim must show in the work it cites, a first draft by code, and sizes without an "in progress" step.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const ledger = (): any => ({
  person: 'me', period: { start: '2026-01-01', end: '2026-12-31' }, couldNotRead: [],
  counts: { finished: 3, given: 0, reported: 0, touched: 3, helped: 0, loggedItems: 0, loggedHours: 0, steps: 0, pagesWritten: 1, pagesImproved: 0, reviews: 0, goals: 0, teams: 0 },
  items: [
    { id: 'SAM-101', kinds: ['finished'], date: '2026-03-01', title: 'Supplier invoice reminders', source: 'jira', size: 12, sizeKnown: true },
    { id: 'SAM-102', kinds: ['finished'], date: '2026-04-01', title: 'Billing database migration', source: 'jira', size: 30, sizeKnown: true },
    { id: 'SAM-103', kinds: ['finished'], date: '2026-05-01', title: 'Order 40 chairs', source: 'jira', size: 2, sizeKnown: true },
    { id: 'page:9', kinds: ['page-written'], date: '2026-05-02', title: 'New starter guide', source: 'confluence', size: 0, sizeKnown: false },
  ],
});
vi.mock('../src/read', () => ({ readLedger: async () => ({ ledger: ledger(), notes: { couldNotRead: [], ms: 0 } }) }));

import { DEFAULT_TEMPLATE, buildLedger, checkSection, checkSentence, firstDraft, forgottenWork } from '@cg/engine-my-year';
import { saveSectionAction } from '../src/actions';

const ach = DEFAULT_TEMPLATE.find((s) => s.id === 'achievements')!;
const why = (s: string) => checkSentence(s, ach, ledger());

describe('"I built the pricing strategy" on work that says nothing of it', () => {
  it('is refused, and the reason says what to do', () => {
    expect(why('I built the pricing strategy [SAM-101].')).toBe('The title of SAM-101, "Supplier invoice reminders", does not show that. Use words from the work, or add (my words) to show the claim is yours');
  });
  it('passes when the claim is marked as the person\'s own, and every reader sees the mark', () => {
    expect(why('I led the pricing strategy (my words) [SAM-101].')).toBeNull();
  });
  it('passes when the claim uses words of the work it cites', () => {
    expect(why('I built the invoice reminder rework [SAM-101].')).toBeNull();
    expect(why('I migrated the billing data [SAM-102].')).toBeNull();
    expect(why('I built the new starter guide [page 9].')).toBeNull();
  });
  it('a claim that only points back at the cited work rests on it', () => {
    expect(why('I built it [SAM-101].')).toBeNull();
    expect(why('I built this [SAM-101].')).toBeNull();
  });
  it.each(['I built the plan [SAM-101].', 'I built the rollout [SAM-101].', 'I built the plan [SAM-101].', 'I built this project [SAM-101].', 'I designed the whole system [SAM-101].'])('%s names a thing the title does not show, so it is refused', (s) => {
    expect(why(s)).toMatch(/does not show that/);
  });
  it('whole words are compared, with their endings off, not first letters', () => {
    expect(why('I built the supply chain [SAM-101].')).toMatch(/does not show that/);
    expect(why('I built the billboard [SAM-102].')).toMatch(/does not show that/);
    expect(why('I built the invoicing reminder [SAM-101].')).toBeNull();
    expect(why('I migrated the databases [SAM-102].')).toBeNull();
    const plans = ledger();
    plans.items[0].title = 'Plan the office move';
    expect(checkSentence('I built the planning [SAM-101].', ach, plans)).toBeNull();
  });
  it('a title with no words in it cannot show a named thing', () => {
    const odd = ledger();
    odd.items.push({ id: 'SAM-104', kinds: ['finished'], date: '2026-06-01', title: '#2481 / 07', source: 'jira', size: 1, sizeKnown: true });
    expect(checkSentence('I built the merger [SAM-104].', ach, odd)).toMatch(/does not show that/);
  });
  it('one of several cited items is enough', () => {
    expect(why('I designed the database move [SAM-101, SAM-102].')).toBeNull();
  });
  it('"(my words)" never excuses a wrong number or work that is not theirs', () => {
    expect(why('I led 9 things (my words) [SAM-101].')).toBe('The number 9 is not a count in your ledger');
    expect(why('I led the pricing strategy (my words) [PG-999].')).toBe('PG-999 is not in your ledger');
  });
});

describe('only the person can vouch: the assistant cannot add (my words) or (my figure)', () => {
  beforeEach(() => mem.clear());
  const save = (text: string) => saveSectionAction({ section: 'achievements', text }, { principal: { accountId: 'me' } });
  it('refuses a mark of the person\'s own that the assistant wrote', async () => {
    const out = await save('I led the pricing strategy (my words) [SAM-101].');
    expect(out).toContain('Only you can add (my words) or (my figure)');
    expect(mem.get('draft:me')).toBeUndefined();
    expect(await save('I cut late payments by 35% (my figure) [SAM-101].')).toContain('Only you can add');
  });
  it('keeps a marked sentence the person already wrote', async () => {
    mem.set('draft:me', { sections: { achievements: 'I led the pricing strategy (my words) [SAM-101].' } });
    expect(await save('I led the pricing strategy (my words) [SAM-101]. I finished the billing database migration [SAM-102].')).toMatch(/^Saved\./);
  });
});

describe('a first draft without the assistant', () => {
  const draft = (id: string, drafted: string[] = []) => firstDraft(ledger(), DEFAULT_TEMPLATE.find((s) => s.id === id)!, new Set(drafted));
  it('writes one sentence for each of the largest finished things, one mark each, and every one passes', () => {
    const text = draft('achievements');
    expect(text).toBe('I finished the billing database migration [SAM-102].\nI finished the supplier invoice reminders [SAM-101].\nI finished the work in [SAM-103].');
    expect(checkSection(text, ach, ledger()).ok).toBe(true);
  });
  it('leaves out what the draft already names', () => {
    expect(draft('achievements', ['SAM-102', 'SAM-101', 'SAM-103'])).toBe('');
  });
  it('writes pages under documents', () => {
    expect(draft('documents')).toBe('I wrote New starter guide [page 9].');
  });
  it('writes nothing for a question of opinion', () => {
    expect(draft('strengths')).toBe('');
  });
});

describe('a workflow with no "in progress" step still has sizes', () => {
  const issue = (key: string, created: string, resolved: string): any => ({ id: key, key, summary: `Work ${key}`, created, resolved: resolved.slice(0, 10), status: 'Done', assignee: 'me', reporter: 'boss', project: 'OPS', storyPoints: null });
  const close = (at: string): any => ({ created: at, author: 'me', items: [{ field: 'status', fromString: 'To Do', toString: 'Done' }] });
  const build = (issues: any[], histories: any) => buildLedger({
    person: 'me', period: { start: '2026-01-01', end: '2026-12-31' }, inProgressStatuses: ['In Progress'], doneStatuses: ['Done'],
    finished: issues, given: issues, reported: [], touched: [], histories, commentDates: {}, worklogs: {}, pagesWritten: [], pagesImproved: [],
  });
  const long = issue('OPS-1', '2026-02-01T09:00:00.000+0000', '2026-03-03T09:00:00.000+0000');
  const short = issue('OPS-2', '2026-04-01T09:00:00.000+0000', '2026-04-03T09:00:00.000+0000');
  const histories = { 'OPS-1': [close('2026-03-03T09:00:00.000+0000')], 'OPS-2': [close('2026-04-03T09:00:00.000+0000')] };

  it('sizes by the days the work was theirs, and says that is what it did', () => {
    const l = build([long, short], histories);
    expect(l.sizeMode).toBe('held');
    expect(l.items.map((i) => [i.id, i.size, i.sizeKnown])).toEqual([['OPS-1', 30, true], ['OPS-2', 2, true]]);
    expect(forgottenWork(l, new Set()).bySize).toBe(true);
  });
  it('days a thing was open are not days spent, so a sentence may not claim them', () => {
    const l = build([long, short], histories);
    expect(checkSentence('I spent 30 days on it [OPS-1].', ach, l)).toBe('The number 30 is not a count in your ledger');
  });
  it('work made and closed in the same minute has no size, as before', () => {
    const quick = issue('OPS-3', '2026-05-01T09:00:00.000+0000', '2026-05-01T09:00:20.000+0000');
    const l = build([quick], { 'OPS-3': [close('2026-05-01T09:00:20.000+0000')] });
    expect(l.sizeMode).toBeUndefined();
    expect(l.items[0].sizeKnown).toBe(false);
  });
});
