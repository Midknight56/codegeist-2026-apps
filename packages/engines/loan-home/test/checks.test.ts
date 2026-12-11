import { describe, it, expect } from 'vitest';
import { checkLoanFields, checkSummary, summaryFromRecord, type Loan } from '../src/index';
import { loan, mark } from './helpers';

function returned(): Loan {
  const l = loan({ status: 'returned' });
  l.objects[0].returnCheck = { checker: 'A', date: '2026-08-03', entries: { 'HM-001-m1': { state: 'as-before' }, 'HM-001-m2': { state: 'changed' } }, newMarks: [{ ...mark('HM-001-n1', { pictureId: 'pic-r' }) }] };
  l.objects[1].returnCheck = { checker: 'A', date: '2026-08-03', entries: { 'HM-002-m1': { state: 'as-before' } }, newMarks: [] };
  return l;
}

describe('save_summary checks', () => {
  it('accepts the summary the code writes', () => {
    const l = returned();
    expect(checkSummary(summaryFromRecord(l), l)).toEqual({ ok: true });
  });
  it('refuses a count that differs from the record', () => {
    const l = returned();
    const r = checkSummary('2 objects. 3 marks at departure. 4 are as before.', l);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.join(' ')).toMatch(/4/);
  });
  it('refuses a mark that does not exist', () => {
    const l = returned();
    const r = checkSummary('The mark HM-001-m9 is unchanged.', l);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.join(' ')).toMatch(/HM-001-m9/);
  });
  it('refuses "no new damage" while a new or changed mark is open', () => {
    const l = returned();
    for (const t of ['There is no new damage.', 'No new damage was found.', 'The objects came back undamaged.', 'Every object returned in the same condition.']) {
      const r = checkSummary(t, l);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reasons.join(' ')).toMatch(/new or changed/);
    }
  });
  it('allows "no new damage" when nothing new or changed is open', () => {
    const l = loan({ status: 'returned' });
    l.objects.forEach((o) => { o.returnCheck = { checker: 'A', date: '2026-08-03', entries: Object.fromEntries(o.marks.map((m) => [m.id, { state: 'as-before' as const }])), newMarks: [] }; });
    expect(checkSummary('No new damage was found.', l)).toEqual({ ok: true });
  });
});

describe('propose_loan_fields checks', () => {
  it('accepts real dates in order', () => {
    expect(checkLoanFields({ start: '2026-02-01', end: '2026-08-01' })).toEqual({ ok: true });
  });
  it('refuses a date that is not a date', () => {
    const r = checkLoanFields({ start: '2026-02-30', end: '2026-08-01' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.join(' ')).toMatch(/start/);
    expect(checkLoanFields({ start: 'soon', end: '2026-08-01' }).ok).toBe(false);
  });
  it('refuses an end before the begin', () => {
    const r = checkLoanFields({ start: '2026-08-01', end: '2026-02-01' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.join(' ')).toMatch(/end is before the start/);
  });
});
