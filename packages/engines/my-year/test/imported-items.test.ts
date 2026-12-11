// Work that was moved in from another tool arrives already Done, so it has no change of status in its history, and Jira history cannot be
// backdated. A team that changed tools has the same gap. Such an item is counted when it is assigned to the person and was resolved in the
// period, and the ledger says it has no history. An item that has a history is judged by the history, as before.
import { describe, expect, it } from 'vitest';
import { buildLedger, jqlFinished, periodOf } from '../src/index';
import type { SearchIssue } from '../src/index';

const P = { start: '2026-01-01', end: '2026-12-06' };
const issue = (key: string, over: Partial<SearchIssue> = {}): SearchIssue => ({
  id: key, key, summary: `Work ${key}`, created: '2026-01-08T09:00:00.000+0000', resolved: '2026-01-13', status: 'Done', assignee: 'me', reporter: 'me', project: 'MSD', type: 'Task', storyPoints: null, ...over,
});
const input = (finished: SearchIssue[], histories: Record<string, any[]> = {}) => ({
  person: 'me', period: P, inProgressStatuses: ['In Progress'], doneStatuses: ['Done'], finished, given: [], reported: [], touched: [], histories, commentDates: {}, worklogs: {}, pagesWritten: [], pagesImproved: [],
});

describe('the query also asks for work assigned to the person and resolved in the period', () => {
  it('has a third clause, after the two that read the history', () => {
    const q = jqlFinished('me', P, ['Done']);
    expect(q).toContain('OR (assignee = "me" AND statusCategory = Done AND resolved >= "2026-01-01" AND resolved < "2026-12-07")');
    expect(q.indexOf('assignee WAS')).toBeLessThan(q.indexOf('assignee = "me"'));
  });
});

describe('an item with no history at all', () => {
  it('is counted as finished on the day it was resolved, and marked as having no history', () => {
    const l = buildLedger(input([issue('MSD-51')], { 'MSD-51': [] }));
    const it = l.items.find((i) => i.id === 'MSD-51')!;
    expect(it.kinds).toContain('finished');
    expect(it.date).toBe('2026-01-13');
    expect(it.noHistory).toBe(true);
  });
  it('is not counted when it is assigned to someone else', () => {
    const l = buildLedger(input([issue('MSD-52', { assignee: 'other' })], { 'MSD-52': [] }));
    expect(l.items.find((i) => i.id === 'MSD-52')).toBeUndefined();
  });
  it('is not counted when it was resolved outside the period', () => {
    const l = buildLedger(input([issue('MSD-53', { resolved: '2025-12-30' })], { 'MSD-53': [] }));
    expect(l.items.find((i) => i.id === 'MSD-53')).toBeUndefined();
  });
  it('an item with a history that closed it by someone else, while it was not mine, is still not counted', () => {
    const history = [{ created: '2026-02-02T10:00:00.000+0000', author: 'other', items: [{ field: 'status', fromString: 'In Progress', toString: 'Done' }] }];
    const l = buildLedger(input([issue('MSD-54', { assignee: 'other' })], { 'MSD-54': history }));
    expect(l.items.find((i) => i.id === 'MSD-54')).toBeUndefined();
  });
  it('an item whose history shows I moved it is counted by the history, with no mark', () => {
    const history = [{ created: '2026-02-02T10:00:00.000+0000', author: 'me', items: [{ field: 'status', fromString: 'In Progress', toString: 'Done' }] }];
    const l = buildLedger(input([issue('MSD-55', { resolved: '2026-02-02' })], { 'MSD-55': history }));
    const it = l.items.find((i) => i.id === 'MSD-55')!;
    expect(it.kinds).toContain('finished');
    expect(it.noHistory).toBeUndefined();
  });
});

describe('the ledger says how many have no history', () => {
  it('counts them, so the screen can say so', () => {
    const l = buildLedger(input([issue('MSD-51'), issue('MSD-56', { resolved: '2026-03-10' })], { 'MSD-51': [], 'MSD-56': [] }));
    expect(l.noHistory).toBe(2);
    expect(periodOf).toBeTypeOf('function');
  });
});
