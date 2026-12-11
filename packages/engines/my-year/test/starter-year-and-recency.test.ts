// The starter year shows only what the app can read, and the month in the forgotten line comes from finished work the draft names.
import { describe, expect, it } from 'vitest';
import { draftMarks, forgottenWork, sampleYear } from '../src/index';

describe('the starter year', () => {
  it('holds no review, goal or team: the app has no permission to read them', () => {
    const y = sampleYear();
    expect(y.ledger.items.filter((i) => i.source === 'graph')).toEqual([]);
    expect([y.ledger.counts.reviews, y.ledger.counts.goals, y.ledger.counts.teams]).toEqual([0, 0, 0]);
    expect(y.ledger.counts.finished).toBe(143);
  });
});

describe('"all from before June" is about finished work', () => {
  it('does not change when the draft also names a page from January', () => {
    const y = sampleYear();
    const page = y.ledger.items.find((i) => i.kinds.includes('page-written') && i.date.startsWith('2026-01'))!;
    expect(page).toBeTruthy();
    const drafted = new Set([...draftMarks(y.draft, y.template, y.ledger), page.id]);
    expect(forgottenWork(y.ledger, drafted).line).toBe('Your draft leaves out 5 of your 10 largest pieces of work, all from before June.');
  });
});
