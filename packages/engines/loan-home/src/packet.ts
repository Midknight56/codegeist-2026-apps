import { effectiveEnd } from './dates';
import { moveTo } from './gates';
import { PAPER_LABEL } from './papers';
import { countLoan, pendingConservator } from './returncheck';
import { appearedWindow, LOOK_LABEL } from './when';
import { STEP_LABEL, type GateConfig, type Loan } from './types';

export interface Packet { title: string; sections: { heading: string; lines: string[] }[]; text: string }

const more = (x?: { answer?: string; workItem?: string }) => `${x?.answer ? ` Conservator: ${x.answer}` : ''}${x?.workItem ? ` Work item ${x.workItem}.` : ''}`;
const where = (x: number, y: number) => `${Math.round(x * 100)}% across, ${Math.round(y * 100)}% down`;

/** The return packet: the loan, each object with old and new marks side by side, who checked, and what is still open. */
export function returnPacket(loan: Loan, summary?: string | null): Packet {
  const title = `Return packet. ${loan.reference}. ${loan.lender} to ${loan.borrower}`;
  const sections: Packet['sections'] = [];
  sections.push({
    heading: 'The loan',
    lines: [
      `Reference ${loan.reference}. ${loan.reason}.`,
      `From ${loan.start} to ${effectiveEnd(loan)}. Status ${STEP_LABEL[loan.status]} on ${loan.statusDate}.`,
      `Borrower: ${loan.borrower}.${loan.contact ? ` Contact: ${loan.contact}.` : ''}`,
    ],
  });
  if (loan.papers?.length) {
    sections.push({ heading: 'Papers', lines: loan.papers.map((p) => `${PAPER_LABEL[p.kind]}: ${p.name}, on ${p.workItem}, added ${p.on}.`) });
  }
  sections.push({ heading: 'The count', lines: [countLoan(loan).line] });
  if (summary?.trim()) sections.push({ heading: 'Summary of the return, checked by code', lines: [summary.trim()] });
  if (loan.overrides.length) {
    sections.push({ heading: 'Gates passed with an override', lines: loan.overrides.map((o) => `${STEP_LABEL[o.to]}, passed by ${o.by} on ${o.on}. Reason: ${o.reason}`) });
  }
  if (loan.facilities?.earlier?.length) {
    sections.push({ heading: 'Facilities report checks taken off', lines: loan.facilities.earlier.map((e) => `Checked by ${e.checkedBy}${e.received ? ` on ${e.received}` : ''}. Taken off by ${e.undoneBy} on ${e.undoneOn}.`) });
  }
  if (loan.reopened?.length) {
    sections.push({ heading: 'Opened again after closing', lines: loan.reopened.map((r) => `By ${r.by} on ${r.on}. Reason: ${r.reason}`) });
  }
  for (const o of loan.objects) {
    const lines: string[] = (o.handovers ?? []).map((h) => `Looked at ${LOOK_LABEL[h.at]} on ${h.date} by ${h.checker} (${h.account ? 'an account on this site' : 'a name typed in, no account'}).`);
    const when = (id: string) => { const w = appearedWindow(o, id); return w ? ` ${w.words}` : ''; };
    for (const m of o.marks) {
      const e = o.returnCheck?.entries[m.id];
      const state = e?.state ?? 'not-yet-seen';
      const d = `${e?.decision ? ` Decision: ${e.decision.replace(/-/g, ' ')}, by ${e.by ?? 'unknown'}.` : ''}${more(e)}`;
      lines.push(`Old mark ${m.id}: ${m.kind}, ${m.sizeMm} mm, ${where(m.x, m.y)}. ${m.note ? `Note: ${m.note}. ` : ''}Checked by ${m.checker} on ${m.date}. At return: ${state.replace(/-/g, ' ')}.${d}${when(m.id)}`);
    }
    for (const m of o.returnCheck?.newMarks ?? []) {
      lines.push(`New mark ${m.id}: ${m.kind}, ${m.sizeMm} mm, ${where(m.x, m.y)}. ${m.note ? `Note: ${m.note}. ` : ''}Found by ${m.checker} on ${m.date}. ${m.decision ? `Decision: ${m.decision.replace(/-/g, ' ')}, by ${m.decidedBy ?? 'unknown'} on ${m.decidedOn ?? 'unknown'}.` : 'No decision yet.'}${more(m)}${when(m.id)}`);
    }
    if (o.returnCheck) lines.push(`Return check by ${o.returnCheck.checker} on ${o.returnCheck.date}.`);
    sections.push({ heading: `${o.number}. ${o.description}`, lines: lines.length ? lines : ['No marks.'] });
  }
  const c = countLoan(loan);
  const open: string[] = [];
  if (c.unaccounted > 0) open.push(`${c.unaccounted} ${c.unaccounted === 1 ? 'mark is' : 'marks are'} not accounted for.`);
  const wait = pendingConservator(loan);
  if (wait > 0) open.push(`${wait} ${wait === 1 ? 'mark waits' : 'marks wait'} for a conservator.`);
  sections.push({ heading: 'Still open', lines: open.length ? open : ['Nothing is open.'] });
  const text = [title, ...sections.flatMap((s) => ['', s.heading, ...s.lines])].join('\n');
  return { title, sections, text };
}

/** The travelling report: one sheet per object for the courier. */
export function travellingReport(loan: Loan, number: string): Packet {
  const o = loan.objects.find((x) => x.number === number);
  if (!o) throw new Error(`${number} is not an object of this loan`);
  const title = `Travelling report. ${o.number}. ${o.description}`;
  const lines = [
    `Crate: ${o.crate ?? 'not set'}.`,
    `Handling: ${o.needs.handling}. Display: ${o.needs.display}. Environment: ${o.needs.environment}.`,
    ...o.marks.map((m) => `Mark ${m.id}: ${m.kind}, ${m.sizeMm} mm, ${where(m.x, m.y)}. ${m.note}`),
    `[ ] Left ${loan.lender}`,
    `[ ] Arrived at ${loan.borrower}`,
    `[ ] Left ${loan.borrower}`,
    `[ ] Arrived at ${loan.lender}`,
  ];
  return { title, sections: [{ heading: 'For the courier', lines }], text: [title, '', ...lines].join('\n') };
}

export type CloseResult = { ok: true; loan: Loan; packet: Packet } | { ok: false; title: string; problems: string[] };

/**
 * Closes a returned loan. It writes the return packet and closes in one act. The loan cannot close while a mark is
 * not accounted for, while a conservator has not answered, or while costs are open.
 */
export function closeLoan(loan: Loan, config: GateConfig, today: string, override?: { by: string; reason: string }): CloseResult {
  // closing is the act that writes the packet, so no gate asks for it first
  const r = moveTo({ ...loan, packetWritten: true }, 'closed', config, today, override);
  if (!r.ok) return r;
  const packet = returnPacket(r.loan);
  return { ok: true, loan: r.loan, packet };
}

