import type { Declaration, Rules } from './types';
import { plainName } from './names';
import { declarationSentence, matchDeclaration } from './rules';
import type { Validation } from './visibility';
import { canProposeSameName } from './visibility';

/** must_i_step_out: the answer is about the caller, from the caller's own declarations only. Never about anyone else. */
export function mustIStepOut(caller: string, counterparty: string, callerDecls: Declaration[], day: string, rules: Rules): { mustStepOut: boolean; because?: string; noted: boolean } {
  const own = callerDecls.filter((d) => d.person === caller);
  const m = matchDeclaration(caller, counterparty, own, day, rules);
  if (m.blocking) return { mustStepOut: true, because: declarationSentence(m.blocking, true), noted: false };
  return { mustStepOut: false, noted: !!m.noted };
}

/** propose_same_name: only the keeper, two names with letters, not already the same, not very long. It makes a proposal the keeper accepts. */
export function validateSameName(a: string, b: string, caller: string, keepers: string[]): Validation {
  const k = canProposeSameName(caller, keepers);
  if (!k.ok) return k;
  const reasons: string[] = [];
  if (!plainName(a) || !plainName(b)) reasons.push('Each name needs letters or numbers, not only punctuation or a legal ending');
  else if (plainName(a) === plainName(b)) reasons.push('These two names are already the same after cleaning');
  if (a.length > 200 || b.length > 200) reasons.push('A name is too long (200 characters at most)');
  return reasons.length ? { ok: false, reasons } : { ok: true };
}
