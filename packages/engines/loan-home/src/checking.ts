import type { Loan } from './types';

/**
 * Records a condition check on one object with no new damage: before it leaves, or on its return. Marks are placed on
 * the pictures; this says who looked and when, which an object with no damage needs too.
 */
export function recordCheck(loan: Loan, number: string, kind: 'departure' | 'return', by: string, today: string): Loan {
  const checker = by.trim();
  const object = loan.objects.find((o) => o.number === number);
  if (!checker || !object) return loan;
  let next = object;
  if (kind === 'departure') {
    if (object.checks.some((c) => c.kind === 'departure')) return loan;
    const pictureIds = object.pictures.filter((p) => p.role === 'departure').map((p) => p.id);
    next = { ...object, checks: [...object.checks, { id: `${number}-cd`, kind: 'departure', date: today, checker, reason: 'Check before it leaves', note: '', overall: 'good', pictureIds }] };
  } else {
    if (object.returnCheck?.checker && object.returnCheck.date) return loan;
    next = { ...object, returnCheck: { entries: {}, newMarks: [], ...object.returnCheck, checker, date: today } };
  }
  return { ...loan, objects: loan.objects.map((o) => (o === object ? next : o)) };
}

/** The yearly condition and display check, done on this day. */
export function recordYearlyCheck(loan: Loan, today: string): Loan {
  return loan.yearlyChecks.includes(today) ? loan : { ...loan, yearlyChecks: [...loan.yearlyChecks, today] };
}
