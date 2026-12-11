import type { RequestReport } from './run';
import { plural } from './kit-local';

/** Who overrode is not stored: the comment on the request is written by that person, so Jira already records it. */
export interface Override {
  reason: string;
  at: string;
}

export function validateOverride(reason: string): { ok: boolean; message?: string } {
  const t = reason.trim();
  if (t.length < 10) return { ok: false, message: 'An override needs a written reason of at least 10 characters' };
  return { ok: true };
}

export interface LockResult {
  ok: boolean;
  reason?: string;
  overridden?: boolean;
  /** Slot names that do not pass. */
  failing: string[];
}

/** The lock: "Documents complete" stays off while a required slot does not pass, unless an agent overrides with a reason. */
export function canComplete(r: RequestReport, override?: Override): LockResult {
  const failing = r.slots.filter((s) => s.required && s.status !== 'pass').map((s) => s.slotName);
  if (failing.length === 0) return { ok: true, failing };
  if (override && validateOverride(override.reason).ok) return { ok: true, overridden: true, failing };
  const n = failing.length;
  return { ok: false, reason: `${n} required ${n === 1 ? 'document does' : 'documents do'} not pass`, failing };
}
void plural;
