// The results of the return check as comma separated lines, to take back into a collections system.
import type { Loan } from './types';
import { appearedWindow } from './when';

const cell = (v: unknown): string => {
  let s = String(v ?? '');
  // a spreadsheet must not read a person's words as a formula
  if (/^[=+@-]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const words = (d?: string) => (d ? d.replace(/-/g, ' ') : '');

export function returnCsv(loan: Loan): string {
  const rows: unknown[][] = [['Object', 'Mark', 'Kind', 'Size mm', 'Note', 'At return', 'Decision', 'Conservator', 'Work item', 'Appeared']];
  for (const o of loan.objects) {
    for (const m of o.marks) {
      const e = o.returnCheck?.entries[m.id];
      rows.push([o.number, m.id, m.kind, m.sizeMm, m.note, words(e?.state ?? 'not-yet-seen'), words(e?.decision), e?.answer, e?.workItem, appearedWindow(o, m.id)?.where]);
    }
    for (const m of o.returnCheck?.newMarks ?? []) rows.push([o.number, m.id, m.kind, m.sizeMm, m.note, 'new', words(m.decision), m.answer, m.workItem, appearedWindow(o, m.id)?.where]);
  }
  return rows.map((r) => r.map(cell).join(',')).join('\n');
}
