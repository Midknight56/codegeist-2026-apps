import { describe, expect, it } from 'vitest';
import { DRAFT_KEEP_DAYS, isDraftExpired, applyPersonalDataReport, sweepPlan } from '../src/index';

describe('a draft is erased after a year without use', () => {
  it('keeps 365 days and erases from the 366th', () => {
    expect(DRAFT_KEEP_DAYS).toBe(365);
    expect(isDraftExpired('2026-06-01T00:00:00.000Z', '2027-06-01T00:00:00.000Z')).toBe(false); // exactly 365 days
    expect(isDraftExpired('2026-06-01T00:00:00.000Z', '2027-06-02T00:00:00.000Z')).toBe(true);
    expect(isDraftExpired('2026-06-01T00:00:00.000Z', '2026-06-02T00:00:00.000Z')).toBe(false);
  });
  it('does not erase a draft whose last use is not known', () => {
    expect(isDraftExpired(undefined, '2030-01-01T00:00:00.000Z')).toBe(false);
    expect(isDraftExpired('not a date', '2030-01-01T00:00:00.000Z')).toBe(false);
  });
});

describe('the personal data report', () => {
  const reported = [{ accountId: 'a', status: 'closed' }, { accountId: 'b', status: 'updated' }, { accountId: 'c', status: 'closed' }, { accountId: 'x', status: 'closed' }];
  it('erases closed accounts that the app holds, and no other', () => {
    expect(applyPersonalDataReport(['a', 'b', 'c'], reported)).toEqual({ erase: ['a', 'c'], keep: ['b'] });
  });
  it('a report with nothing to do erases nothing', () => {
    expect(applyPersonalDataReport(['a'], [])).toEqual({ erase: [], keep: ['a'] });
  });
});

describe('the weekly sweep', () => {
  const accounts = [{ id: 'a', lastOpened: '2026-12-01T00:00:00.000Z' }, { id: 'b', lastOpened: '2025-01-01T00:00:00.000Z' }, { id: 'c', lastOpened: '2026-12-01T00:00:00.000Z' }];
  it('erases closed accounts and drafts nobody opened for more than a year, with the reason', () => {
    const p = sweepPlan(accounts, '2026-12-07T00:00:00.000Z', ['c']);
    expect(p.erase).toEqual(['b', 'c']);
    expect(p.reasons).toEqual({ b: 'unused', c: 'closed' });
  });
  it('says closed first when an account is both', () => {
    expect(sweepPlan(accounts, '2026-12-07T00:00:00.000Z', ['b']).reasons).toEqual({ b: 'closed' });
  });
});
