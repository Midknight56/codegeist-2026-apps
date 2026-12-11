import type { Declaration, Person, Rules } from './types';
import { matchDeclaration } from './rules';

export interface ApprovalRecord {
  requestKey: string;
  counterparty: string;
  /** The day the approval was completed. */
  day: string;
  /** Only the people who answered. */
  decisions: { person: string; decision: 'approved' | 'declined' }[];
}

export function quarterOf(day: string): { start: string; end: string } {
  const [y, m] = day.split('-').map(Number);
  const q = Math.floor((m - 1) / 3);
  const startM = q * 3 + 1;
  const endM = startM + 2;
  const lastDay = new Date(Date.UTC(y, endM, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  return { start: `${y}-${pad(startM)}-01`, end: `${y}-${pad(endM)}-${pad(lastDay)}` };
}

const dayOf = (d: any): string | null => {
  const s = typeof d === 'string' ? d : d?.iso8601 ?? d?.jira ?? null;
  return s ? String(s).slice(0, 10) : null;
};

/** Reads GET /rest/servicedeskapi/request/{key}/approval. Only finished approvals, and only the people who answered. */
export function parseApprovals(requestKey: string, counterparty: string, answer: any): ApprovalRecord[] {
  const out: ApprovalRecord[] = [];
  for (const a of answer?.values ?? []) {
    if (a.finalDecision !== 'approved' && a.finalDecision !== 'declined') continue;
    const day = dayOf(a.completedDate);
    if (!day) continue;
    const decisions = (a.approvers ?? [])
      .filter((x: any) => (x.approverDecision === 'approved' || x.approverDecision === 'declined') && typeof x.approver?.accountId === 'string' && x.approver.accountId.length > 0)
      .map((x: any) => ({ person: x.approver?.accountId as string, decision: x.approverDecision as 'approved' | 'declined' }));
    out.push({ requestKey, counterparty, day, decisions });
  }
  return out;
}

export interface LookBack {
  total: number;
  flagged: { requestKey: string; person: string; declarationId: string; counterparty: string; day: string }[];
  /** The number of approvals (not people) that were flagged. */
  flaggedCount: number;
  line: string;
}

/** The look back: approvals made in the quarter, and the ones decided by a person with an open matching declaration. */
export function lookBack(approvals: ApprovalRecord[], decls: Declaration[], quarter: { start: string; end: string }, rules: Rules): LookBack {
  const inQ = approvals.filter((a) => a.day >= quarter.start && a.day <= quarter.end);
  const flagged: LookBack['flagged'] = [];
  const flaggedApprovals = new Set<ApprovalRecord>();
  for (const a of inQ) {
    for (const d of a.decisions) {
      const m = matchDeclaration(d.person, a.counterparty, decls, a.day, rules);
      if (m.blocking) {
        flagged.push({ requestKey: a.requestKey, person: d.person, declarationId: m.blocking.id, counterparty: a.counterparty, day: a.day });
        flaggedApprovals.add(a);
      }
    }
  }
  const total = inQ.length;
  const n = flaggedApprovals.size;
  let line: string;
  if (total === 0) line = 'No approvals this quarter.';
  else {
    const head = `${total} ${total === 1 ? 'approval' : 'approvals'} this quarter.`;
    line = n === 0 ? `${head} None were made by a person with a declared interest.` : `${head} ${n} ${n === 1 ? 'was' : 'were'} made by a person with a declared interest.`;
  }
  return { total, flagged, flaggedCount: n, line };
}

/** The yearly round: who confirmed "nothing new" or added a declaration this year, and who did not. */
export function roundStatus(people: Person[], answers: { person: string; at: string; nothingNew: boolean }[], year: number): { answered: Person[]; notAnswered: Person[] } {
  const done = new Set(answers.filter((a) => a.at.startsWith(String(year))).map((a) => a.person));
  return { answered: people.filter((p) => done.has(p.id)), notAnswered: people.filter((p) => !done.has(p.id)) };
}

/** The closed accounts in Atlassian's personal data report that the app holds. Their data is erased (F164). Others in the answer are not ours. */
export function closedAccounts(stored: string[], reported: { accountId: string; status: string }[]): string[] {
  const closed = new Set(reported.filter((r) => r.status === 'closed').map((r) => r.accountId));
  return stored.filter((id) => closed.has(id));
}
