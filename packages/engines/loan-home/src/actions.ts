import { appearedWindow } from './when';
import { refusal, toolResult } from '@cg/kit';
import { checkLoanFields, checkSummary } from './checks';
import { isIsoDate } from './dates';
import { openItems } from './gates';
import { returnPacket } from './packet';
import { countLoan } from './returncheck';
import { STEP_LABEL, type GateConfig, type Loan } from './types';

/** An agent proposes, a person accepts: a proposal changes nothing until it is accepted. */
export interface LoanProposal {
  id: string;
  fields: Partial<Pick<Loan, 'start' | 'end' | 'borrower' | 'contact' | 'reason'>>;
  /** the loan it is for */
  loan?: string;
  by: string;
  at: string;
}

export interface LhStore {
  loan(): Promise<Loan | null>;
  /** every loan of the site, where there is more than one */
  all?(): Promise<Loan[]>;
  config(): Promise<GateConfig>;
  summaryText(reference?: string): Promise<string | null>;
  saveSummary(text: string, reference?: string): Promise<void>;
  proposals(): Promise<LoanProposal[]>;
  saveProposals(p: LoanProposal[]): Promise<void>;
}

const NO_LOAN = 'There is no loan yet. Load one or start a loan in the app first';
const SOURCE = [{ label: 'Loan Home record' }];
const CLOSED_LOAN = 'This loan is closed and its record is locked';
/** The loan a call is about: the one it names, or the one holding what it names. Else the first. */
async function pick(store: LhStore, wants: (l: Loan) => boolean): Promise<Loan | null> {
  const list = store.all ? await store.all() : [await store.loan()].filter((l): l is Loan => !!l);
  return list.find(wants) ?? list[0] ?? null;
}
const named = (ref: string | undefined) => (l: Loan) => !!ref?.trim() && l.reference.toLowerCase() === ref.trim().toLowerCase();
const noLoan = (ref: string) => `No loan named "${ref}"`;
const same = (l: Loan, ref: string | undefined) => !ref || !ref.trim() || l.reference.toLowerCase() === ref.trim().toLowerCase();
/**
 * The one loan that holds what a call names. A thing lent more than once is asked about by loan, so an answer is never
 * about the wrong one.
 */
async function holding(store: LhStore, loan: string | undefined, has: (l: Loan) => boolean, what: string): Promise<{ l: Loan } | { say: string }> {
  const list = store.all ? await store.all() : [await store.loan()].filter((l): l is Loan => !!l);
  if (!list.length) return { say: NO_LOAN + '.' };
  if (loan?.trim()) {
    const l = list.find(named(loan));
    return l ? { l } : { say: noLoan(loan) + '.' };
  }
  const hits = list.filter(has);
  return hits.length > 1 ? { say: `${what} is on ${hits.length} loans: ${hits.map((l) => l.reference).join(', ')}. Name the loan.` } : { l: hits[0] ?? list[0] };
}
const where = (x: number, y: number) => `${Math.round(x * 100)}% across, ${Math.round(y * 100)}% down`;

export async function saveSummary(store: LhStore, input: { loan: string; text: string }): Promise<string> {
  const l = await pick(store, named(input.loan));
  if (!l) return refusal([NO_LOAN]);
  if (!same(l, input.loan)) return refusal([noLoan(input.loan)]);
  if (l.status === 'closed') return refusal([CLOSED_LOAN]);
  const text = String(input.text ?? '').trim();
  if (!text) return refusal(['The summary has no text']);
  const r = checkSummary(text, l);
  if (!r.ok) return refusal(r.reasons);
  await store.saveSummary(text, l.reference);
  return `Saved. The summary is saved on loan ${l.reference}.`;
}

/** A letter to the borrower about a new or changed mark. Text only: the person sends it, the app never does. */
export async function draftBorrowerLetter(store: LhStore, input: { mark: string; loan?: string }): Promise<string> {
  const wanted = String(input.mark ?? '').trim().toLowerCase();
  const found = await holding(store, input.loan, (x) => x.objects.some((o) => [...o.marks, ...(o.returnCheck?.newMarks ?? [])].some((m) => m.id.toLowerCase() === wanted)), `Mark ${String(input.mark ?? '').trim()}`);
  if ('say' in found) return found.say;
  const l = found.l;
  const ref = String(input.mark ?? '').trim();
  for (const o of l.objects) {
    const picture = (id: string) => o.pictures.find((p) => p.id === id)?.label ?? 'the picture';
    const news = o.returnCheck?.newMarks.find((m) => m.id.toLowerCase() === ref.toLowerCase());
    const oldMark = o.marks.find((m) => m.id.toLowerCase() === ref.toLowerCase());
    const entry = oldMark ? o.returnCheck?.entries[oldMark.id] : undefined;
    const m = news ?? (oldMark && entry?.state === 'changed' ? oldMark : undefined);
    if (m) {
      const kind = news ? 'new' : 'changed';
      const decision = news?.decision ?? entry?.decision;
      const view = decision === 'happened-on-loan' ? 'We believe it happened while the object was on loan.'
        : decision === 'missed-at-departure' ? 'We believe it was already there when it left and was not recorded then.'
          : 'We have not yet decided how this mark arose.';
      return [
        `Draft letter to ${l.borrower}, about loan ${l.reference}`,
        '',
        'Dear colleague,',
        '',
        `On its return we checked ${o.number}, ${o.description}. We found a ${kind} mark, ${m.id}: a ${m.kind} of about ${m.sizeMm} mm on the picture "${picture(m.pictureId)}", ${where(m.x, m.y)}. ${m.note}.`,
        `${appearedWindow(o, m.id)?.words ?? `It was recorded by ${m.checker} on ${m.date}.`} ${view}`,
        'Please tell us what you know about it.',
        '',
        `Yours, ${l.lender}`,
        '',
        'You send this letter yourself. The app does not send it.',
      ].join('\n');
    }
    if (oldMark) return `${oldMark.id} is not a new or changed mark, so there is nothing to write to the borrower about it.`;
  }
  return `No mark named "${ref}" on this loan.`;
}

export async function getOpenItems(store: LhStore, input: { loan: string }, today: string): Promise<string> {
  const l = await pick(store, named(input.loan));
  if (!l) return NO_LOAN + '.';
  if (!same(l, input.loan)) return noLoan(input.loan) + '.';
  const marks = { notYetSeen: [] as string[], changedWithNoDecision: [] as string[], newWithNoDecision: [] as string[], waitingForConservator: [] as string[] };
  for (const o of l.objects) {
    for (const m of o.marks) {
      const e = o.returnCheck?.entries[m.id];
      if (!e || e.state === 'not-yet-seen') marks.notYetSeen.push(m.id);
      else if (e.state === 'changed' && !e.decision) marks.changedWithNoDecision.push(m.id);
      else if (e.decision === 'ask-conservator') marks.waitingForConservator.push(m.id);
    }
    for (const m of o.returnCheck?.newMarks ?? []) {
      if (!m.decision) marks.newWithNoDecision.push(m.id);
      else if (m.decision === 'ask-conservator') marks.waitingForConservator.push(m.id);
    }
  }
  return toolResult({ reference: l.reference, step: STEP_LABEL[l.status], line: countLoan(l).line, items: openItems(l, await store.config(), today), openMarks: marks }, SOURCE);
}

export async function loanStatus(store: LhStore, input: { loan: string }): Promise<string> {
  const l = await pick(store, named(input.loan));
  if (!l) return NO_LOAN + '.';
  if (!same(l, input.loan)) return noLoan(input.loan) + '.';
  const c = countLoan(l);
  return toolResult({ reference: l.reference, step: STEP_LABEL[l.status], since: l.statusDate, lender: l.lender, borrower: l.borrower, unaccounted: c.unaccounted, line: c.line }, SOURCE);
}

export async function marksForObject(store: LhStore, input: { object: string; loan?: string }): Promise<string> {
  const found = await holding(store, input.loan, (x) => x.objects.some((o) => o.number.toLowerCase() === String(input.object ?? '').trim().toLowerCase()), `Object ${String(input.object ?? '').trim()}`);
  if ('say' in found) return found.say;
  const l = found.l;
  const o = l.objects.find((x) => x.number.toLowerCase() === String(input.object ?? '').trim().toLowerCase());
  if (!o) return toolResult({ found: false, object: input.object }, SOURCE);
  const at = (id: string) => (o.returnCheck?.entries[id]?.state ?? 'not-yet-seen').replace(/-/g, ' ');
  return toolResult({
    found: true, loan: l.reference, object: o.number, description: o.description,
    marks: o.marks.map((m) => ({ id: m.id, kind: m.kind, sizeMm: m.sizeMm, note: m.note, atReturn: at(m.id), appeared: appearedWindow(o, m.id)?.where ?? null })),
    newMarks: (o.returnCheck?.newMarks ?? []).map((m) => ({ id: m.id, kind: m.kind, sizeMm: m.sizeMm, decision: m.decision ?? null, appeared: appearedWindow(o, m.id)?.where ?? null })),
  }, SOURCE);
}

export async function returnPacketTool(store: LhStore, input: { loan: string }): Promise<string> {
  const l = await pick(store, named(input.loan));
  if (!l) return NO_LOAN + '.';
  if (!same(l, input.loan)) return noLoan(input.loan) + '.';
  const p = returnPacket(l, await store.summaryText(l.reference));
  return toolResult({ reference: l.reference, title: p.title, text: p.text }, SOURCE);
}

export async function proposeLoanFields(
  store: LhStore,
  input: { loan: string; start?: string; end?: string; borrower?: string; contact?: string; reason?: string },
  by: string,
  now = '1970-01-01',
): Promise<string> {
  const l = await pick(store, named(input.loan));
  if (!l) return refusal([NO_LOAN]);
  if (!same(l, input.loan)) return refusal([noLoan(input.loan)]);
  if (l.status === 'closed') return refusal([CLOSED_LOAN]);
  const fields: LoanProposal['fields'] = {};
  for (const k of ['start', 'end', 'borrower', 'contact', 'reason'] as const) {
    const v = input[k];
    if (typeof v === 'string' && v.trim()) fields[k] = v.trim();
  }
  if (Object.keys(fields).length === 0) return refusal(['The proposal has no fields']);
  const reasons: string[] = [];
  const own = checkLoanFields({ start: fields.start, end: fields.end });
  if (!own.ok) reasons.push(...own.reasons);
  else {
    const s = fields.start ?? l.start;
    const e = fields.end ?? l.end;
    if (isIsoDate(s) && isIsoDate(e) && e < s) reasons.push('The end is before the start');
  }
  if (reasons.length) return refusal(reasons);
  const list = await store.proposals();
  await store.saveProposals([...list, { id: `p-${list.length + 1}-${now}`, loan: l.reference, fields, by, at: now }]);
  return `Proposed. A person accepts it on the Loan file screen: ${Object.keys(fields).join(', ')}.`;
}

/** What a person's acceptance does to the loan. */
export function acceptLoanProposal(loan: Loan, p: LoanProposal): Loan {
  return { ...loan, ...p.fields };
}
