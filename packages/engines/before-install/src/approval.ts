// The approval record (plan 6.3). An approval covers one exact version and its fingerprint. A new version, or the same
// version with other bytes, needs a new approval. The approval is made of a reason for every finding.
import { refusal, runChecks, type Check as CheckFn } from '@cg/kit';
import type { Check, Finding } from './analyse';

export type ApprovalState = 'requested' | 'checked' | 'approved' | 'refused' | 'replaced';
export interface Approval {
  name: string;
  version: string;
  fingerprint: string;
  state: ApprovalState;
  /** a reason for each finding id */
  reasons: Record<string, string>;
  approver?: string;
  /** the account of the approver, kept so a closed account can be erased (weekly personal data report) */
  approverId?: string;
  /** when the approver's name was read, reported with the account id every week */
  approverReadAt?: string;
  at?: string;
  /** the work item that holds the request, and so the history */
  workItem?: string;
  /** the approved version has an install script, so npm's allowScripts line is written for it */
  installScript?: boolean;
}

export type ApproveResult = { ok: true; approval: Approval } | { ok: false; refusal: string; reasons: string[] };

/** The things a person decides on: every finding that counts. Information lines need no reason. */
export const needsReason = (c: Check): Finding[] => c.findings.filter((f) => f.severity === 'finding');

export function approve(c: Check, reasons: Record<string, string>, approver: string, at: string): ApproveResult {
  const checks: CheckFn<Check>[] = [
    (x) => (x.fingerprint ? null : 'This version has no fingerprint, so an approval could not be tied to it'),
    (x) => (x.droppedFindings ? `${x.droppedFindings} findings were cut from this list, so a reason cannot cover them. Refuse this version, or check a smaller package` : null),
    (x) => (x.verdict.level === 'blocked' ? `${x.verdict.words}. A version on the malicious list cannot be approved` : null),
    () => (approver.trim() ? null : 'A named approver is needed'),
    (x) => {
      const missing = needsReason(x).filter((f) => !(reasons[f.id] ?? '').trim());
      return missing.length ? `Every finding needs a reason. Missing for ${missing.map((f) => `${f.rule} ${f.file.startsWith('(') ? f.file : `(${f.file}${f.line ? `, line ${f.line}` : ''})`}`).join('; ')}` : null;
    },
  ];
  const r = runChecks(c, checks);
  if (!r.ok) return { ok: false, refusal: refusal(r.reasons), reasons: r.reasons };
  const kept: Record<string, string> = {};
  for (const f of needsReason(c)) kept[f.id] = reasons[f.id].trim();
  return { ok: true, approval: { name: c.name, version: c.version, fingerprint: c.fingerprint as string, state: 'approved', reasons: kept, approver: approver.trim(), at, installScript: c.findings.some((f) => f.rule === 'I1') } };
}

/** Is this exact version, with these exact bytes, approved? */
export function isApproved(list: Approval[], name: string, version: string, fingerprint?: string): { approved: boolean; why: string; approval?: Approval } {
  const same = list.filter((a) => a.name === name && a.version === version && a.state === 'approved');
  if (!same.length) {
    const other = list.find((a) => a.name === name && a.state === 'approved');
    return { approved: false, why: other ? `${name} ${other.version} is approved, but ${version} is not. A new version needs a new approval.` : `${name} ${version} has no approval.` };
  }
  // a fingerprint that is given must match exactly (an empty one never does); only when none is given is the first approval used, and the answer says so
  const hit = fingerprint === undefined ? same[0] : same.find((a) => a.fingerprint !== '' && a.fingerprint === fingerprint);
  if (!hit) return { approved: false, why: `${name} ${version} was approved with other bytes. The fingerprint changed, so it needs a new approval.`, approval: same[0] };
  const unchecked = fingerprint === undefined ? ' No fingerprint was given, so the bytes were not compared.' : '';
  return { approved: true, why: `${name} ${version} was approved by ${hit.approver} on ${hit.at?.slice(0, 10)}.${unchecked}`, approval: hit };
}

/**
 * Adds an approval or a refusal. Any earlier approval of the same name and version becomes "replaced": a new approval with other
 * bytes replaces it, and a refusal ends it. The earlier entry stays in the list as history, and only "approved" ever counts.
 */
export function record(list: Approval[], a: Approval): Approval[] {
  const next = list
    .filter((x) => !(x.name === a.name && x.version === a.version && x.fingerprint === a.fingerprint && x.state === a.state))
    // the newest decision on a version is the only one that stands, whether the older one said yes or no
    .map((x) => (x.name === a.name && x.version === a.version && (x.state === 'approved' || x.state === 'refused') ? { ...x, state: 'replaced' as const } : x));
  return [...next, a];
}

/** A person refuses a version: the reason is kept and nothing is approved. */
export function refuse(c: Check, reason: string, by: string, at: string): ApproveResult {
  if (!reason.trim()) return { ok: false, refusal: refusal(['A reason is needed']), reasons: ['A reason is needed'] };
  return { ok: true, approval: { name: c.name, version: c.version, fingerprint: c.fingerprint ?? '', state: 'refused', reasons: { all: reason.trim() }, approver: by.trim(), at } };
}

/** Every account the app holds something about, for the weekly personal data report. */
export const accountsStored = (list: Approval[]): string[] => [...new Set(list.map((a) => a.approverId).filter((x): x is string => !!x))];

/** The oldest time a name of this account was read. A name kept before the time was stored counts as very old. */
export function readAtOf(list: Approval[], accountId: string): string | undefined {
  return list.filter((a) => a.approverId === accountId).map((a) => a.approverReadAt ?? '2020-01-01T00:00:00Z').sort()[0];
}

/** A changed account: its approvals take the name read now. */
export function renameAccounts(list: Approval[], renamed: Map<string, string>, now: string): Approval[] {
  return list.map((a) => {
    const name = a.approverId ? renamed.get(a.approverId) : undefined;
    return name === undefined ? a : { ...a, approver: name, approverReadAt: now };
  });
}

/** A closed account: its name and id go. What was decided, and why, stays. */
export function forgetAccounts(list: Approval[], closed: string[]): Approval[] {
  const gone = new Set(closed);
  return list.map((a) => {
    if (!a.approverId || !gone.has(a.approverId)) return a;
    const { approverId: _id, approverReadAt: _at, ...rest } = a;
    return { ...rest, approver: 'Former member' };
  });
}
