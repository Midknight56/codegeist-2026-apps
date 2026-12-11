import type { Loan, LoanObject, Mark, Picture } from '../src/types';

export function mark(id: string, over: Partial<Mark> = {}): Mark {
  return { id, pictureId: 'pic-d', x: 0.4, y: 0.6, kind: 'scratch', sizeMm: 12, note: 'thin line', checker: 'A. Registrar', date: '2026-01-10', reason: 'before it leaves', checkId: 'chk-d', ...over };
}

export function obj(number: string, marks: Mark[] = [], over: Partial<LoanObject> = {}): LoanObject {
  const pictures: Picture[] = [
    { id: 'pic-d', role: 'departure', label: 'Front', rightsAllow: true, width: 800, height: 600, drawing: { shape: 'vase' } },
    { id: 'pic-r', role: 'return', label: 'Front', rightsAllow: true, width: 800, height: 600, drawing: { shape: 'vase' } },
  ];
  return {
    number, description: `Object ${number}`, sizeMm: { h: 300, w: 200, d: 200 }, needs: { display: 'Under glass', environment: 'Steady light', handling: 'Two people' },
    pictures,
    checks: [{ id: 'chk-d', kind: 'departure', date: '2026-01-10', checker: 'A. Registrar', reason: 'before it leaves', note: '', overall: 'good', pictureIds: ['pic-d'] }],
    marks, ...over,
  };
}

/** A loan that satisfies every gate up to "closed" once the return is done. */
export function loan(over: Partial<Loan> = {}): Loan {
  return {
    reference: 'L-TEST-1', lender: 'Lender Museum', borrower: 'Borrower Gallery', contact: 'curator@example.org', address: '1 High Street',
    reason: 'Summer exhibition', start: '2026-02-01', end: '2026-08-01', specialConditions: 'Display under glass',
    status: 'requested', statusDate: '2026-01-05',
    approvedBy: 'Head of collections', approvalDate: '2026-01-12',
    agreementSigned: { lender: '2026-01-20', borrower: '2026-01-22' },
    insurance: { kind: 'insurance', ref: 'POL-77', date: '2026-01-25', renewal: '2026-12-31' },
    facilities: { asked: true, received: '2026-01-18', checkedBy: 'A. Registrar' },
    dispatchDate: '2026-02-01', travellingReportMade: true,
    yearlyChecks: [], overrides: [], customDone: {},
    objects: [obj('HM-001', [mark('HM-001-m1'), mark('HM-001-m2', { x: 0.7 })]), obj('HM-002', [mark('HM-002-m1')])],
    ...over,
  };
}
