import { SHAPES } from './drawings';
import { daysBetween } from './dates';
import type { Loan, Picture } from './types';

/** An empty loan of the person's own: a request with no dates and no objects yet. */
export function newLoan(museum: string, today: string, taken: string[] = []): Loan {
  let n = 1;
  while (taken.includes(`LOAN-${today.slice(0, 4)}-${n}`)) n++;
  return {
    reference: `LOAN-${today.slice(0, 4)}-${n}`,
    lender: museum,
    borrower: '',
    contact: '',
    address: '',
    reason: '',
    start: '',
    end: '',
    specialConditions: '',
    status: 'requested',
    statusDate: today,
    agreementSigned: {},
    yearlyChecks: [],
    overrides: [],
    customDone: {},
    objects: [],
  };
}

export type AddObjectResult = { ok: true; loan: Loan } | { ok: false; problem: string };

/** Adds one object, with a drawing made by the app for each end of the trip, so marks can be placed. */
export function addObject(loan: Loan, input: { number: string; description: string; shape: string }): AddObjectResult {
  const number = input.number.trim();
  const description = input.description.trim();
  if (!number) return { ok: false, problem: 'Give the object a number' };
  if (!description) return { ok: false, problem: 'Say what the object is' };
  if (loan.objects.some((o) => o.number === number)) return { ok: false, problem: `The loan already has an object ${number}` };
  const shape = (SHAPES as readonly string[]).includes(input.shape) ? input.shape : 'box';
  const picture = (role: Picture['role'], label: string): Picture => ({
    id: `${number}-${role[0]}`, role, label, rightsAllow: true, width: 800, height: 600, drawing: { shape, tone: loan.objects.length },
  });
  const object = {
    number,
    description,
    sizeMm: { h: 0, w: 0, d: 0 },
    needs: { display: 'not set', environment: 'not set', handling: 'not set' },
    pictures: [picture('departure', 'Front, before it left'), picture('return', 'Front, on return')],
    checks: [],
    marks: [],
  };
  return { ok: true, loan: { ...loan, objects: [...loan.objects, object] } };
}

/** The line on the board card about time: how long to the end date, or since when it came back. */
export function endLine(loan: Loan, today: string): string {
  if (loan.status === 'returned' || loan.status === 'closed') return `Since ${loan.statusDate}`;
  const end = loan.extension?.newEnd || loan.end;
  if (!end) return 'No end date yet';
  const days = daysBetween(today, end);
  const n = Math.abs(days);
  return `${n} ${n === 1 ? 'day' : 'days'} ${days >= 0 ? 'to' : 'past'} the end date`;
}
