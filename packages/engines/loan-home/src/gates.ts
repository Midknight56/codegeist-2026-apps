import { plural } from '@cg/kit';
import { isIsoDate, yearlyDue } from './dates';
import { countLoan, pendingConservator } from './returncheck';
import { STEPS, STEP_LABEL, type GateConfig, type Loan, type Override, type Step } from './types';

const has = (s: string | undefined): boolean => !!s && s.trim().length > 0;
/** A real calendar date written as YYYY-MM-DD. Words such as "next spring" do not pass. */
const okDate = (s: string | undefined): boolean => !!s && isIsoDate(s);

function returnCheckDone(loan: Loan): string[] {
  return loan.objects.filter((o) => !(o.returnCheck && has(o.returnCheck.checker) && okDate(o.returnCheck.date))).map((o) => `The return check for ${o.number}`);
}

/** What a step still needs. An empty list means the gate is open. */
export function gateNeeds(loan: Loan, to: Step, config: GateConfig, today: string): string[] {
  const out: string[] = [];
  if (!config.off.includes(to)) {
    switch (to) {
      case 'agreed':
        if (!has(loan.reason)) out.push('The reason for the loan');
        if (!okDate(loan.start)) out.push('A fixed begin date');
        if (!okDate(loan.end)) out.push('A fixed end date');
        else if (okDate(loan.start) && loan.end < loan.start) out.push('An end date that is not before the begin date');
        if (!has(loan.approvedBy)) out.push('Who approved the loan');
        if (!okDate(loan.approvalDate)) out.push('When the loan was approved');
        break;
      case 'ready':
        if (!loan.objects.length) out.push('At least one object');
        if (!okDate(loan.agreementSigned.lender)) out.push('The agreement signed by the lender');
        if (!okDate(loan.agreementSigned.borrower)) out.push('The agreement signed by the borrower');
        if (!loan.insurance || !has(loan.insurance.ref)) out.push('Proof of insurance or indemnity');
        if (loan.facilities?.asked && !(okDate(loan.facilities.received) && has(loan.facilities.checkedBy))) out.push('The facilities report from the borrower, received and checked');
        for (const o of loan.objects) {
          const ok = o.checks.some((c) => c.kind === 'departure' && c.pictureIds.some((id) => o.pictures.some((p) => p.id === id)));
          if (!ok) out.push(`A condition check with pictures for ${o.number}`);
        }
        break;
      case 'sent':
        if (!okDate(loan.dispatchDate)) out.push('A dispatch date');
        if (!loan.travellingReportMade) out.push('The travelling report');
        break;
      case 'on-loan':
        // a check done up to `leadDays` before the anniversary counts, the same as on the board
        for (const d of yearlyDue(loan, today, 0, config.leadDays)) out.push(`The yearly condition and display check due on ${d}`);
        break;
      case 'extended': {
        const e = loan.extension;
        if (!okDate(e?.requestedOn)) out.push('The request to extend, with its date');
        if (!okDate(e?.answeredOn)) out.push('The answer in writing, with its date');
        if (!okDate(e?.newEnd)) out.push('The new end date');
        else if (okDate(loan.end) && (e?.newEnd as string) <= loan.end) out.push('A new end date after the current end date');
        if (!e?.agreementCurrent) out.push('The agreement checked as still current');
        break;
      }
      case 'returned':
        if (!okDate(loan.receiptDate)) out.push('The receipt of the objects');
        out.push(...returnCheckDone(loan));
        break;
      case 'closed': {
        const n = countLoan(loan).unaccounted;
        if (n > 0) out.push(`${plural(n, 'mark is', 'marks are')} not accounted for`);
        const c = pendingConservator(loan);
        if (c > 0) out.push(`${plural(c, 'mark waits', 'marks wait')} for a conservator`);
        if (!loan.costsSettled) out.push('The costs settled');
        if (config.waitForItems) out.push(...(loan.waiting ?? []).map((w) => `Work item ${w}`));
        break;
      }
      default:
        break;
    }
  }
  for (const g of config.custom) if (g.to === to && !loan.customDone[g.id]) out.push(g.need);
  return out;
}

/** The work items opened for marks of this loan, each once. */
export function followUpKeys(loan: Loan): string[] {
  const keys = loan.objects.flatMap((o) => [...Object.values(o.returnCheck?.entries ?? {}), ...(o.returnCheck?.newMarks ?? [])].map((m) => m.workItem));
  return [...new Set(keys.filter((k): k is string => !!k))];
}

export function nextSteps(status: Step): Step[] {
  switch (status) {
    case 'on-loan': return ['extended', 'returned'];
    case 'closed': return [];
    default: return [STEPS[STEPS.indexOf(status) + 1]];
  }
}

export type MoveResult = { ok: true; loan: Loan } | { ok: false; title: string; problems: string[] };

/**
 * Moves a loan to its next step. A gate that is not met stops it, unless a named person passes it with a written
 * reason. An override is kept on the loan and shown in the packet.
 */
export function moveTo(loan: Loan, to: Step, config: GateConfig, today: string, override?: { by: string; reason: string }): MoveResult {
  const next = nextSteps(loan.status);
  if (!next.includes(to)) {
    const names = next.map((s) => STEP_LABEL[s]).join(' or ');
    return { ok: false, title: 'A loan moves one step at a time.', problems: [`A loan moves one step at a time. The next step is ${names || 'none: the loan is closed'}.`] };
  }
  const needs = gateNeeds(loan, to, config, today);
  let overrides: Override[] = loan.overrides;
  if (needs.length) {
    if (!override) return { ok: false, title: `The loan cannot move to ${STEP_LABEL[to]} yet: ${plural(needs.length, 'thing')} to settle.`, problems: needs };
    if (!config.overriders.some((p) => p.toLowerCase() === override.by.trim().toLowerCase())) {
      return { ok: false, title: `${override.by || 'This person'} is not named to pass a gate.`, problems: needs };
    }
    if (override.reason.trim().split(/\s+/).filter((w) => w.length > 1).length < 3) return { ok: false, title: 'An override needs a written reason: say why in a few words.', problems: needs };
    overrides = [...loan.overrides, { to, by: override.by.trim(), reason: override.reason.trim(), on: today }];
  }
  return { ok: true, loan: { ...loan, status: to, statusDate: today, overrides } };
}

/** What stops a loan from closing, every open item. */
export function openItems(loan: Loan, config: GateConfig, today: string): string[] {
  const out = gateNeeds(loan, 'closed', config, today);
  // the agent cannot see where a work item stands, so it names what will be asked at the close
  const keys = config.waitForItems && !config.off.includes('closed') && loan.waiting === undefined ? followUpKeys(loan) : [];
  return keys.length ? [...out, `Follow up work items must be done: ${keys.join(', ')}`] : out;
}
