// What a registrar puts right on a loan of their own, and what a decision becomes in Jira.
import type { Alignment, Point } from './align';
import type { Decision, Loan, LoanObject, MarkKind, Overall } from './types';
import { appearedWindow } from './when';
import { markLabel } from './marks';

const onObject = (loan: Loan, number: string, fn: (o: LoanObject) => LoanObject): Loan => ({ ...loan, objects: loan.objects.map((o) => (o.number === number ? fn(o) : o)) });

export interface ObjectPatch { description?: string; h?: number; w?: number; d?: number; crate?: string; display?: string; environment?: string; handling?: string }

export function editObject(loan: Loan, number: string, p: ObjectPatch): Loan {
  const size = (v: number | undefined, old: number) => (v !== undefined && Number.isFinite(v) && v >= 0 ? v : old);
  return onObject(loan, number, (o) => ({
    ...o,
    description: p.description?.trim() || o.description,
    crate: p.crate !== undefined ? p.crate.trim() || undefined : o.crate,
    sizeMm: { h: size(p.h, o.sizeMm.h), w: size(p.w, o.sizeMm.w), d: size(p.d, o.sizeMm.d) },
    needs: { display: p.display?.trim() || o.needs.display, environment: p.environment?.trim() || o.needs.environment, handling: p.handling?.trim() || o.needs.handling },
  }));
}

export const removeObject = (loan: Loan, number: string): Loan => ({ ...loan, objects: loan.objects.filter((o) => o.number !== number) });

/** A mark can go while nothing was decided on it: a new mark with no decision, or a departure mark not yet seen on return. */
export function removeMark(loan: Loan, number: string, markId: string): Loan {
  return onObject(loan, number, (o) => {
    const fresh = o.returnCheck?.newMarks.find((m) => m.id === markId);
    if (fresh) return fresh.decision ? o : { ...o, returnCheck: { ...o.returnCheck!, newMarks: o.returnCheck!.newMarks.filter((m) => m !== fresh) } };
    if (o.returnCheck?.entries[markId]) return o;
    return { ...o, marks: o.marks.filter((m) => m.id !== markId) };
  });
}

/** A mark is put right while nothing rests on it: a departure mark not yet seen on return, or a new mark not decided. */
export function editMark(loan: Loan, number: string, markId: string, patch: { kind?: MarkKind; sizeMm?: number; note?: string }): Loan {
  const clean = <T extends { kind: MarkKind; sizeMm: number; note: string }>(m: T): T => ({
    ...m, kind: patch.kind ?? m.kind, note: patch.note ?? m.note,
    sizeMm: patch.sizeMm !== undefined && Number.isFinite(patch.sizeMm) && patch.sizeMm > 0 ? patch.sizeMm : m.sizeMm,
  });
  return onObject(loan, number, (o) => {
    const fresh = o.returnCheck?.newMarks.find((m) => m.id === markId);
    if (fresh) return fresh.decision ? o : { ...o, returnCheck: { ...o.returnCheck!, newMarks: o.returnCheck!.newMarks.map((m) => (m === fresh ? clean(m) : m)) } };
    if (o.returnCheck?.entries[markId]) return o;
    return { ...o, marks: o.marks.map((m) => (m.id === markId ? clean(m) : m)) };
  });
}

/** The conservator's answer decides a mark that waited for it. Their words are kept. */
export function answerConservator(loan: Loan, number: string, markId: string, decision: 'missed-at-departure' | 'happened-on-loan', words: string, by: string, on: string): Loan {
  const answer = words.trim();
  const o = loan.objects.find((x) => x.number === number);
  const fresh = o?.returnCheck?.newMarks.find((m) => m.id === markId);
  const entry = o?.returnCheck?.entries[markId];
  if (!answer || !by.trim() || !o?.returnCheck || (fresh?.decision ?? entry?.decision) !== 'ask-conservator') return loan;
  return onObject(loan, number, (x) => ({
    ...x, returnCheck: {
      ...x.returnCheck!,
      newMarks: x.returnCheck!.newMarks.map((m) => (m.id === markId ? { ...m, decision, answer, decidedBy: by, decidedOn: on } : m)),
      entries: x.returnCheck!.entries[markId] ? { ...x.returnCheck!.entries, [markId]: { ...x.returnCheck!.entries[markId], decision, answer, by, on } } : x.returnCheck!.entries,
    },
  }));
}

export function setOverall(loan: Loan, number: string, kind: 'departure' | 'return' | 'yearly', overall: Overall): Loan {
  return onObject(loan, number, (o) => ({ ...o, checks: o.checks.map((c) => (c.kind === kind ? { ...c, overall } : c)) }));
}

export const OVERALL_MEANING: Record<Overall, string> = {
  excellent: 'no marks worth noting',
  good: 'small old marks, stable',
  fair: 'marks that need watching',
  poor: 'damage that needs a conservator before travel',
  'very poor': 'not fit to travel',
};

/** The place on the return photo of a spot marked on the departure photo, for two photos lined up from two points. */
export function inReturnPicture(p: Point, a: Alignment, returnAspect: number, departureAspect: number): Point {
  const x = p.x - a.shiftX;
  const y = p.y * departureAspect - a.shiftY * returnAspect;
  const c = Math.cos(a.turn);
  const s = Math.sin(a.turn);
  return { x: (c * x + s * y) / a.scale, y: (-s * x + c * y) / a.scale / returnAspect };
}

export function followUpItem(loan: Loan, number: string, markId: string, decision: Decision): { summary: string; lines: string[] } {
  const o = loan.objects.find((x) => x.number === number);
  const mark = [...(o?.marks ?? []), ...(o?.returnCheck?.newMarks ?? [])].find((m) => m.id === markId);
  const about = `${number} on loan ${loan.reference}`;
  return {
    summary: `${decision === 'ask-conservator' ? 'Conservator to look' : 'Damage on loan'}: ${about}`,
    lines: [
      `${o?.description ?? number}. Borrower: ${loan.borrower || 'not set'}.`,
      `${o ? markLabel(o, markId) : markId}: ${mark?.kind ?? 'mark'}, ${mark?.sizeMm ?? 0} mm. ${mark?.note ?? ''}`.trim(),
      // the stretch of the journey, so the person who gets the work item need not open the loan to learn who had the object
      ...(o ? [appearedWindow(o, markId)?.words ?? ''].filter(Boolean) : []),
      decision === 'ask-conservator' ? 'Look at it and say what happened. The loan stays open until it is decided.' : 'It happened on loan. Tell the borrower and send a report.',
    ],
  };
}

/** The next free mark id, so a removed mark's number is not given to another while a later one stands. */
export function nextMarkId(ids: string[], prefix: string): string {
  const used = ids.filter((id) => id.startsWith(prefix)).map((id) => Number(id.slice(prefix.length)) || 0);
  return `${prefix}${Math.max(0, ...used) + 1}`;
}

/** The number of a page, from what a person pasted: the number itself or the page's address. */
export function pageIdOf(text: string): string {
  const t = text.trim();
  return /^\d{1,20}$/.test(t) ? t : /(?:\/pages\/|[?&]pageId=)(\d{1,20})/.exec(t)?.[1] ?? '';
}
