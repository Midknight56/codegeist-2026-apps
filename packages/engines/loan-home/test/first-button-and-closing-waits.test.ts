// First button and closing waits.
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, followUpKeys, gateNeeds, openItems, buildSample, strings, leaks, type Loan } from '../src';

const sample = (): Loan => buildSample().loan;

describe('the first button says the same words in both views', () => {
  it('names the loan it loads, with no sample word', () => {
    expect(strings(false).loadSample).toBe('Load loan L-2026-014');
    expect(strings(true).loadSample).toBe('Load loan L-2026-014');
    expect(leaks(strings(true).loadSample)).toEqual([]);
  });
  it('is named by the line under it', () => {
    for (const p of [false, true]) expect(strings(p).firstRunNote.startsWith('Loan L-2026-014')).toBe(true);
  });
});

describe('closing can wait for the follow up work items', () => {
  const withItems = (): Loan => {
    const l = sample();
    const [a, b] = [l.objects[6], l.objects[2]];
    return {
      ...l,
      objects: l.objects.map((o) => {
        if (o === a) return { ...o, returnCheck: { ...o.returnCheck!, newMarks: o.returnCheck!.newMarks.map((m, i) => (i ? m : { ...m, workItem: 'QA-14' })) } };
        if (o === b) return { ...o, returnCheck: { ...o.returnCheck!, newMarks: o.returnCheck!.newMarks.map((m, i) => (i ? m : { ...m, workItem: 'QA-15' })) } };
        return o;
      }),
    };
  };
  const on = { ...DEFAULT_CONFIG, waitForItems: true };

  it('lists each key once', () => {
    expect(followUpKeys(withItems()).sort()).toEqual(['QA-14', 'QA-15']);
    expect(followUpKeys(sample())).toEqual([]);
  });
  it('names a work item that is not done', () => {
    const needs = gateNeeds({ ...withItems(), waiting: ['QA-14 is not done (To Do)'] }, 'closed', on, '2026-12-08');
    expect(needs).toContain('Work item QA-14 is not done (To Do)');
  });
  it('asks nothing of them when the museum has not switched it on', () => {
    const needs = gateNeeds({ ...withItems(), waiting: ['QA-14 is not done (To Do)'] }, 'closed', DEFAULT_CONFIG, '2026-12-08');
    expect(needs.some((n) => n.startsWith('Work item'))).toBe(false);
  });
  it('names the work items in the list of what stops the close', () => {
    expect(openItems(withItems(), on, '2026-12-08')).toContain('Follow up work items must be done: QA-15, QA-14');
    expect(openItems(withItems(), DEFAULT_CONFIG, '2026-12-08').join()).not.toContain('QA-14');
  });
  it('asks nothing when the closing gate is off', () => {
    const needs = gateNeeds({ ...withItems(), waiting: ['QA-14 is not done (To Do)'] }, 'closed', { ...on, off: ['closed'] }, '2026-12-08');
    expect(needs).toEqual([]);
  });
});
