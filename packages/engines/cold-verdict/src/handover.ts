// What leaves the screen: a record a person can hand to an auditor, and the work item a hold becomes.
import type { CvDecision, CvTicket } from './actions';
import type { Profile } from './types';
import type { LotTicketResult } from './verdict';

const when = (t: number) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
/** 2026-12-08T14:32:05.000Z as 2026-12-08 14:32 UTC */
export const utc = (at: string) => `${at.slice(0, 16).replace('T', ' ')} UTC`;
const word = (v: string) => (v === 'cannot-judge' ? 'cannot judge' : v);

export function recordText(ticket: CvTicket, result: LotTicketResult, profile: Profile | null, hold?: CvDecision, lotRejected?: { ticket: string; by: string }): string {
  const v = result.verdict;
  const lines = [
    `Cold Verdict record ${ticket.id}.`,
    `Lot ${ticket.lot || 'not set'}. ${ticket.summary}. File ${ticket.fileName}.`,
    `File fingerprint ${ticket.fingerprint}.`,
    ...(lotRejected && lotRejected.ticket !== ticket.id ? [`Lot ${ticket.lot} was rejected on ${lotRejected.ticket} by ${lotRejected.by}.`] : []),
    '',
    result.numberLine,
    `Verdict by the written rules: ${word(v.verdict)}.${v.verdict === 'cannot-judge' ? '' : ` Rule ${v.ruleLabel ?? v.ruleNo}. ${v.rule}`}`,
    ...(result.analysis?.excursions ?? []).map((e) => `Outside the range from ${when(e.start)} to ${when(e.end)}, peak ${Number(e.peak.toFixed(1))} degrees.`),
    '',
    profile ? `Allowance: ${profile.product}, version ${profile.version}. Source: ${profile.source}.${profile.acceptedBy ? ` Accepted by ${profile.acceptedBy}.` : ' Not accepted.'}` : 'No allowance on file.',
    ...(hold?.judged ? [`When it was decided: ${word(hold.judged.verdict)}. Rule ${hold.judged.ruleLabel ?? hold.judged.ruleNo}. ${hold.judged.rule}${hold.judged.version ? ` Allowance ${hold.judged.product}, version ${hold.judged.version}.` : ''}`] : []),
    hold && hold.status !== 'waiting'
      ? `${hold.status === 'released' ? 'Released' : 'Rejected'} by ${hold.decidedBy}${hold.decidedAt ? ` at ${utc(hold.decidedAt)}` : hold.decidedOn ? ` on ${hold.decidedOn}` : ''}. Reason: ${hold.reason}`
      : 'No decision by a person.',
    ...(hold?.workItem ? [`Work item ${hold.workItem}.`] : []),
  ];
  return lines.join('\n');
}

export function holdWorkItem(ticket: CvTicket, result: LotTicketResult, team?: string): { summary: string; lines: string[] } {
  const v = result.verdict;
  return {
    summary: `Hold to decide: ${ticket.id}, lot ${ticket.lot || 'not set'}`,
    lines: [
      result.numberLine,
      `Rule ${v.ruleLabel ?? v.ruleNo}. ${v.rule}`,
      `Record: ${ticket.summary}. File ${ticket.fileName}.`,
      'Decide release or reject in Cold Verdict, on the Holds screen.',
      ...(team?.trim() ? [`For the team ${team.trim().slice(0, 80)}.`] : []),
    ],
  };
}
