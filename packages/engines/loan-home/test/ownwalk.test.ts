import { describe, it, expect } from 'vitest';
import { addObject, closeLoan, DEFAULT_CONFIG, gateNeeds, moveTo, newLoan, recordCheck, recordYearlyCheck, type Loan, type Step } from '../src/index';

const day = '2026-12-07';
function step(loan: Loan, to: Step): Loan {
  const r = moveTo(loan, to, DEFAULT_CONFIG, day);
  expect(r.ok ? [] : r.problems, `to ${to}`).toEqual([]);
  return r.ok ? r.loan : loan;
}

describe('a loan of your own reaches Closed with nothing passed by override', () => {
  it('walks every step with an object that has no damage', () => {
    const added = addObject(newLoan('My museum', day), { number: '1', description: 'Jug', shape: 'jug' });
    if (!added.ok) throw new Error('no object');
    let loan: Loan = { ...added.loan, reason: 'Show', start: '2026-12-10', end: '2027-02-01', approvedBy: 'Dana Lee', approvalDate: day };
    loan = step(loan, 'agreed');
    loan = { ...loan, agreementSigned: { lender: day, borrower: day }, insurance: { kind: 'insurance', ref: 'P-1', date: day } };
    expect(gateNeeds(loan, 'ready', DEFAULT_CONFIG, day)).toEqual(['A condition check with pictures for 1']);
    loan = recordCheck(loan, '1', 'departure', 'Dana Lee', day);
    loan = step(loan, 'ready');
    loan = { ...loan, dispatchDate: day, travellingReportMade: true };
    loan = step(step(loan, 'sent'), 'on-loan');
    loan = { ...loan, receiptDate: day };
    expect(gateNeeds(loan, 'returned', DEFAULT_CONFIG, day)).toEqual(['The return check for 1']);
    loan = recordCheck(loan, '1', 'return', 'Dana Lee', day);
    loan = step(loan, 'returned');
    loan = { ...loan, costsSettled: true, packetWritten: true };
    const closed = closeLoan(loan, DEFAULT_CONFIG, day);
    expect(closed.ok && closed.loan.status).toBe('closed');
  });
  it('a check is recorded once and keeps what is already on the object', () => {
    const added = addObject(newLoan('m', day), { number: '1', description: 'Jug', shape: 'jug' });
    if (!added.ok) throw new Error('no object');
    const once = recordCheck(added.loan, '1', 'departure', 'A', day);
    expect(recordCheck(once, '1', 'departure', 'B', day).objects[0].checks).toHaveLength(1);
    const back = recordCheck(once, '1', 'return', 'A', day);
    expect(back.objects[0].returnCheck).toMatchObject({ checker: 'A', date: day, entries: {}, newMarks: [] });
    expect(recordCheck(once, '1', 'departure', ' ', day)).toBe(once);
  });
  it('a yearly check is recorded with its date, once', () => {
    const loan = recordYearlyCheck(newLoan('m', day), day);
    expect(recordYearlyCheck(loan, day).yearlyChecks).toEqual([day]);
  });
});
