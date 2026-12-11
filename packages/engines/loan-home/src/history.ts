import type { Loan, MarkKind } from './types';

export interface KnownMark { id: string; kind: MarkKind; sizeMm: number; note: string; /** found when it came back from that loan */ atReturn: boolean }
export interface OtherLoan { reference: string; borrower: string; step: Loan['status']; since: string; marks: KnownMark[] }

/** The same object number on the site's other loans, newest first, with every mark each of them recorded. */
export function onOtherLoans(loans: Loan[], current: string, number: string): OtherLoan[] {
  const out: OtherLoan[] = [];
  for (const l of loans) {
    if (l.reference === current) continue;
    const o = l.objects.find((x) => x.number.toLowerCase() === number.toLowerCase());
    if (!o) continue;
    const mark = (atReturn: boolean) => (m: { id: string; kind: MarkKind; sizeMm: number; note: string }): KnownMark => ({ id: m.id, kind: m.kind, sizeMm: m.sizeMm, note: m.note, atReturn });
    out.push({ reference: l.reference, borrower: l.borrower, step: l.status, since: l.statusDate, marks: [...o.marks.map(mark(false)), ...(o.returnCheck?.newMarks ?? []).map(mark(true))] });
  }
  return out.sort((a, b) => b.since.localeCompare(a.since));
}
