// Where the damage of a loan happened, the mark behind a work item, and a summary that is wrong twice.
import { describe, expect, it } from 'vitest';
import { buildSample, checkSummary, damageByStretch, marksOfWorkItem } from '../src';

const loan = () => buildSample().loan;

describe('where the damage of a loan happened', () => {
  it('counts the new and changed marks by stretch, the most first', () => {
    expect(damageByStretch(loan())).toEqual([
      { where: 'while the borrower had it', marks: ['HM-007, mark 2', 'HM-007, N1'] },
      { where: 'on the way back', marks: ['HM-003, N1'] },
    ]);
  });
  it('is empty when nothing is new or changed', () => {
    const l = loan();
    for (const o of l.objects) if (o.returnCheck) { o.returnCheck.newMarks = []; o.returnCheck.entries = {}; }
    expect(damageByStretch(l)).toEqual([]);
  });
});

describe('the mark behind a work item', () => {
  it('names the object, the mark and when it appeared, and nothing private', () => {
    const l = loan();
    l.objects.find((o) => o.number === 'HM-007')!.returnCheck!.newMarks[0].workItem = 'CON-9';
    const [m] = marksOfWorkItem(l, 'CON-9');
    expect(m).toMatchObject({ loan: 'L-2026-014', object: 'HM-007', mark: 'N1', kind: 'chip' });
    expect(m.appeared).toContain('Appeared while the borrower had it.');
    expect(JSON.stringify(m)).not.toContain(l.contact);
    expect(marksOfWorkItem(l, 'CON-1')).toEqual([]);
  });
});

describe('a summary that is wrong twice is refused for both', () => {
  it('moves the damage and invents a mark', () => {
    const r = checkSummary('The chip on HM-007 appeared on the way back. HM-009-n4 is a new crack.', loan());
    expect(r.ok).toBe(false);
    const why = !r.ok ? r.reasons.join(' | ') : '';
    expect(why).toContain('The text names HM-009-n4, which is not on this loan');
    // the digits inside an id are not a count
    expect(why).not.toContain('without saying what it counts');
    expect(why).toContain('The text places damage on the way back, but the record places HM-007, mark 2: while the borrower had it');
  });
});
