/** A draft is erased when it has not been opened for more than this many days (plan 05 section 10). */
export const DRAFT_KEEP_DAYS = 365;

/** Whether a draft was last used more than `days` days before `now`. A draft with no known last use is kept, and stamped at its next opening. */
export function isDraftExpired(lastOpened: string | undefined | null, now: string, days: number = DRAFT_KEEP_DAYS): boolean {
  if (!lastOpened) return false;
  const last = Date.parse(lastOpened);
  const at = Date.parse(now);
  if (Number.isNaN(last) || Number.isNaN(at)) return false;
  return (at - last) / 86400000 > days;
}

/** The accounts to erase after Atlassian's report: the ones it calls closed that the app holds. Others in the answer are not ours. */
export function applyPersonalDataReport(stored: string[], reported: { accountId: string; status: string }[]): { erase: string[]; keep: string[] } {
  const closed = new Set(reported.filter((r) => r.status === 'closed').map((r) => r.accountId));
  return { erase: stored.filter((id) => closed.has(id)), keep: stored.filter((id) => !closed.has(id)) };
}

/** The weekly sweep: closed accounts first, then drafts that nobody opened for more than 365 days. */
export function sweepPlan(accounts: { id: string; lastOpened?: string }[], now: string, closed: string[]): { erase: string[]; reasons: Record<string, 'closed' | 'unused'> } {
  const reasons: Record<string, 'closed' | 'unused'> = {};
  for (const a of accounts) {
    if (closed.includes(a.id)) reasons[a.id] = 'closed';
    else if (isDraftExpired(a.lastOpened, now)) reasons[a.id] = 'unused';
  }
  return { erase: Object.keys(reasons), reasons };
}
