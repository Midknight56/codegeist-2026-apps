import type { Loan } from './types';

export type SaveResult = { ok: true; loan: Loan } | { ok: false };

/**
 * Each stored loan has a number that rises with every save. A save names the number it was made on. If another person
 * saved in between, the numbers differ and the save is refused, so one person never wipes what another ticked.
 */
export function saveOver(stored: Loan | null, next: Loan, base: number | undefined): SaveResult {
  if (stored && (stored.rev ?? 0) !== (base ?? 0)) return { ok: false };
  return { ok: true, loan: { ...next, rev: (stored?.rev ?? 0) + 1 } };
}
