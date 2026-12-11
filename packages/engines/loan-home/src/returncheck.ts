import { plural } from '@cg/kit';
import { isIsoDate } from './dates';
import type { Decision, Loan, LoanObject, MarkState, NewMark, ReturnCheck } from './types';

export interface LoanCount {
  objects: number;
  atDeparture: number;
  asBefore: number;
  changed: number;
  notYetSeen: number;
  newMarks: number;
  unaccounted: number;
  line: string;
}

/**
 * The count of the main screen. A departure mark with no entry is "not yet seen". Not accounted for =
 * not yet seen + changed marks with no decision + new marks with no decision.
 */
export function countLoan(loan: Loan): LoanCount {
  let atDeparture = 0, asBefore = 0, changed = 0, notYetSeen = 0, newMarks = 0, open = 0;
  for (const o of loan.objects) {
    for (const m of o.marks) {
      atDeparture++;
      const e = o.returnCheck?.entries[m.id];
      const state: MarkState = e?.state ?? 'not-yet-seen';
      if (state === 'as-before') asBefore++;
      else if (state === 'changed') { changed++; if (!e?.decision) open++; }
      else notYetSeen++;
    }
    for (const n of o.returnCheck?.newMarks ?? []) { newMarks++; if (!n.decision) open++; }
  }
  const unaccounted = notYetSeen + open;
  const asked = pendingConservator(loan);
  const tail = unaccounted === 0
    ? (asked ? `Every mark is ticked and decided. ${asked} ${asked === 1 ? 'waits' : 'wait'} for a conservator.` : 'Every mark is accounted for.')
    : `${unaccounted} ${unaccounted === 1 ? 'is' : 'are'} not yet accounted for.`;
  const objects = loan.objects.length;
  return {
    objects, atDeparture, asBefore, changed, notYetSeen, newMarks, unaccounted,
    line: `${plural(objects, 'object')}. ${plural(atDeparture, 'mark')} at departure. At return: ${asBefore} as before, ${changed} changed, ${newMarks} new. ${tail}`,
  };
}

export const unaccounted = (loan: Loan): number => countLoan(loan).unaccounted;

/** The objects that still hold a mark nobody has accounted for, with how many. */
export function openByObject(loan: Loan): { number: string; open: number }[] {
  return loan.objects.map((o) => ({ number: o.number, open: countLoan({ ...loan, objects: [o] }).unaccounted })).filter((o) => o.open > 0);
}
export const openLine = (loan: Loan): string => openByObject(loan).map((o) => `${o.number}: ${o.open}`).join(', ');

/** Marks that wait for a conservator's answer: the loan stays open. */
export function pendingConservator(loan: Loan): number {
  let n = 0;
  for (const o of loan.objects) {
    for (const e of Object.values(o.returnCheck?.entries ?? {})) if (e.decision === 'ask-conservator') n++;
    for (const m of o.returnCheck?.newMarks ?? []) if (m.decision === 'ask-conservator') n++;
  }
  return n;
}

/** A mark is ticked or decided by a named person on a real date. */
function needWho(by: string, on: string): void {
  if (!by || !by.trim()) throw new Error('Name who decides');
  if (!isIsoDate(on)) throw new Error(`The date "${on}" is not a date`);
}

function mapObject(loan: Loan, number: string, fn: (o: LoanObject) => LoanObject): Loan {
  if (!loan.objects.some((o) => o.number === number)) throw new Error(`${number} is not an object of this loan`);
  return { ...loan, objects: loan.objects.map((o) => (o.number === number ? fn(o) : o)) };
}

function withReturnCheck(o: LoanObject, by: string, on: string): ReturnCheck {
  return o.returnCheck ?? { checker: by, date: on, entries: {}, newMarks: [] };
}

/** Ticks a departure mark "as before", "changed" or "not yet seen". */
export function setMarkState(loan: Loan, number: string, markId: string, state: MarkState, by: string, on: string): Loan {
  needWho(by, on);
  return mapObject(loan, number, (o) => {
    if (!o.marks.some((m) => m.id === markId)) throw new Error(`${markId} is not a mark of ${number}`);
    const rc = withReturnCheck(o, by, on);
    return { ...o, returnCheck: { ...rc, entries: { ...rc.entries, [markId]: { state, by, on } } } };
  });
}

/** A changed mark gets a decision, the same three as a new mark. */
export function decideChanged(loan: Loan, number: string, markId: string, decision: Decision, by: string, on: string): { loan: Loan; followUp: FollowUp[] } {
  needWho(by, on);
  const next = mapObject(loan, number, (o) => {
    const rc = o.returnCheck;
    const e = rc?.entries[markId];
    if (!rc || !e || e.state !== 'changed') throw new Error(`${markId} is not marked as changed`);
    return { ...o, returnCheck: { ...rc, entries: { ...rc.entries, [markId]: { ...e, decision, by, on } } } };
  });
  return { loan: next, followUp: followUpOf(decision) };
}

export type FollowUp = 'tell-the-borrower' | 'open-a-work-item' | 'open-a-work-item-for-the-conservator';

export function followUpOf(decision: Decision): FollowUp[] {
  if (decision === 'happened-on-loan') return ['tell-the-borrower', 'open-a-work-item'];
  if (decision === 'ask-conservator') return ['open-a-work-item-for-the-conservator'];
  return [];
}

/** A new mark at return gets one decision. The follow up says what the app does next. */
export function decideNewMark(loan: Loan, number: string, markId: string, decision: Decision, by: string, on: string): { loan: Loan; followUp: FollowUp[] } {
  needWho(by, on);
  const next = mapObject(loan, number, (o) => {
    const rc = o.returnCheck;
    if (!rc || !rc.newMarks.some((m) => m.id === markId)) throw new Error(`There is no new mark ${markId} on ${number}`);
    const newMarks: NewMark[] = rc.newMarks.map((m) => (m.id === markId ? { ...m, decision, decidedBy: by, decidedOn: on } : m));
    return { ...o, returnCheck: { ...rc, newMarks } };
  });
  return { loan: next, followUp: followUpOf(decision) };
}
