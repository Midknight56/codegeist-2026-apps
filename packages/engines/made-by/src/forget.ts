import type { Delegate } from './access';
import type { GameRecord } from './types';

/** A waiting suggestion keeps the account of who asked. "agent" means no account. */
const asker = (p: { by: string }): string | undefined => (p.by === 'agent' ? undefined : p.by);

/** Every account the app holds something about, for the weekly personal data report. */
export function accountsStored(record: GameRecord | null, delegates: Delegate[], proposals: { by: string }[] = []): string[] {
  return [...new Set([...(record?.people ?? []).map((p) => p.accountId), ...delegates.map((d) => d.accountId), ...proposals.map(asker)].filter((x): x is string => !!x))];
}

/**
 * Closed accounts leave the waiting suggestions. A role suggested for a person whose account closed goes with them,
 * as it holds their name. `record` is the record as it was before their entry was erased.
 */
export function forgetProposals<P extends { by: string; kind: string; targetId: string }>(proposals: P[], closed: string[], record: GameRecord | null): P[] {
  const gone = new Set(closed);
  const erased = new Set((record?.people ?? []).filter((p) => p.accountId && gone.has(p.accountId)).map((p) => p.id));
  return proposals.filter((p) => !(p.kind === 'role' && erased.has(p.targetId))).map((p) => (gone.has(p.by) ? { ...p, by: 'agent' } : p));
}
