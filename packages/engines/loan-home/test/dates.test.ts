import { describe, it, expect } from 'vitest';
import { dueItems } from '../src/index';
import { loan } from './helpers';

describe('dates that matter', () => {
  it('lists the loan end date, the insurance renewal and the yearly check when they are near', () => {
    const l = loan({ status: 'on-loan', start: '2025-03-10', end: '2026-04-10', insurance: { kind: 'insurance', ref: 'P', date: '2025-03-01', renewal: '2026-03-20' } });
    const items = dueItems(l, '2026-03-01', 60);
    expect(items.map((i) => [i.kind, i.date, i.daysLeft])).toEqual([
      ['yearly-check', '2026-03-10', 9],
      ['insurance-renewal', '2026-03-20', 19],
      ['loan-end', '2026-04-10', 40],
    ]);
  });
  it('leaves out dates that are far away or already done', () => {
    const l = loan({ status: 'on-loan', start: '2025-03-10', end: '2026-12-10', yearlyChecks: ['2026-03-08'] });
    expect(dueItems(l, '2026-03-01', 30).map((i) => i.kind)).toEqual([]);
  });
  it('says how late an overdue date is with a negative number', () => {
    const l = loan({ status: 'on-loan', end: '2026-02-20' });
    expect(dueItems(l, '2026-03-01', 30).find((i) => i.kind === 'loan-end')?.daysLeft).toBe(-9);
  });
  it('gives nothing for a closed loan', () => {
    expect(dueItems(loan({ status: 'closed', end: '2026-03-02' }), '2026-03-01', 30)).toEqual([]);
  });
});
