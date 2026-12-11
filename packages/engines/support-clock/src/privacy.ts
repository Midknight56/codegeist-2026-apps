// The names this app keeps: who approved an exception and who asked for one. Each name goes with the account id and the
// time the name was read, so it can be reported to Atlassian every week, then erased or read again.
import type { Component, Decision } from './types';

export const FORMER = 'Former member';
/** for a name kept before the read time was stored: old enough that Atlassian asks for it to be read again */
const UNKNOWN_READ = '2020-01-01T00:00:00Z';

/** One entry per account, with the oldest read time of its name. */
export function accountsStored(list: Component[]): { accountId: string; updatedAt: string }[] {
  const seen = new Map<string, string>();
  const note = (id: string | undefined, at = UNKNOWN_READ) => {
    if (!id) return;
    const old = seen.get(id);
    if (old === undefined || at < old) seen.set(id, at);
  };
  for (const c of list) {
    for (const d of [c.decision, ...(c.history ?? [])]) if (d?.kind === 'exception') note(d.approverId, d.approverReadAt);
    if (c.request) note(c.request.requestedById, c.request.requestedByReadAt);
  }
  return [...seen].map(([accountId, updatedAt]) => ({ accountId, updatedAt }));
}

/**
 * Closed accounts lose their name and id. Changed accounts get the name read now. A request name with no account id could
 * never be reported, so it goes. A component that needs no change is returned as the same object.
 */
export function updateAccounts(list: Component[], closed: string[], renamed: Map<string, string>, now: string): { list: Component[]; changed: boolean } {
  const gone = new Set(closed);
  let changed = false;
  const out = list.map((c) => {
    let next = c;
    // the same rule for the decision that holds now and for every past one
    const decided = (d: Decision): Decision => {
      if (d.kind !== 'exception' || !d.approverId) return d;
      const { approverId, approverReadAt, ...rest } = d;
      if (gone.has(approverId)) return { ...rest, approver: FORMER };
      const name = renamed.get(approverId);
      return name === undefined ? d : { ...d, approver: name, approverReadAt: now };
    };
    if (next.decision) { const d = decided(next.decision); if (d !== next.decision) next = { ...next, decision: d }; }
    if (next.history) { const h = next.history.map(decided); if (h.some((d, n) => d !== next.history![n])) next = { ...next, history: h }; }
    const r = next.request;
    if (r) {
      const { requestedBy, requestedById, requestedByReadAt, ...rest } = r;
      if (!requestedById) {
        if (requestedBy !== undefined && requestedBy !== FORMER) next = { ...next, request: rest };
      } else if (gone.has(requestedById)) next = { ...next, request: { ...rest, requestedBy: FORMER } };
      else if (renamed.has(requestedById)) next = { ...next, request: { ...r, requestedBy: renamed.get(requestedById), requestedByReadAt: now } };
    }
    if (next !== c) changed = true;
    return next;
  });
  return { list: out, changed };
}
