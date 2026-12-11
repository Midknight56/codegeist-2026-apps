import type { DeclKind, Declaration, Rules } from './types';
import { sameName } from './names';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-03-03" to "3 Mar 2026". */
export function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

function addMonths(iso: string, months: number): string {
  const d = new Date(iso + 'T00:00:00Z');
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}

/**
 * Whether a declaration applies on a day: it has started, it has not ended, an ownership is at or over the threshold,
 * and a former employer is inside its years. Whether it is "noted, does not block" is decided in matchDeclaration.
 */
export function isOpen(d: Declaration, day: string, rules: Rules): boolean {
  if (d.since > day) return false;
  // `until` is the day it ended: it no longer counts on that day. One ended today does not block today, and one declared and ended
  // on the same day never counts.
  if (d.until && d.until <= day) return false;
  if (d.kind === 'former-employer') return day <= addMonths(d.since, Math.round(rules.formerEmployerYears * 12));
  if (d.kind === 'ownership') return d.share !== undefined && d.share >= rules.ownershipThresholdPercent;
  return true;
}

export interface Match {
  blocking: Declaration | null;
  noted: Declaration | null;
}

/** The declarations of one person that match a firm on a day. A noted one is reported, but it does not block. */
export function matchDeclaration(person: string, counterparty: string, decls: Declaration[], day: string, rules: Rules): Match {
  const hits = decls.filter((d) => d.person === person && sameName(counterparty, d.counterparty, d.otherNames) && isOpen(d, day, rules));
  return { blocking: hits.find((d) => !d.noted) ?? null, noted: hits.find((d) => !!d.noted) ?? null };
}

const pct = (n: number) => `${Number.isInteger(n) ? n : Math.round(n * 10) / 10}%`;

/** One sentence about a declaration. `you` writes it for the person who made it. */
export function declarationSentence(d: Declaration, you = false): string {
  const head = you ? 'You declared' : 'Declared';
  const on = `on ${fmtDate(d.since)}.`;
  const kinds: Record<DeclKind, string> = {
    ownership: `${head} a ${pct(d.share ?? 0)} share in ${d.counterparty} ${on}`,
    relative: `${head} a close relative at ${d.counterparty} ${on}`,
    'former-employer': `${head} that ${you ? 'you' : 'they'} left ${d.counterparty} ${on}`,
    'paid-by': `${head} a payment from ${d.counterparty} ${on}`,
    'outside-business': `${head} an outside business with ${d.counterparty} ${on}`,
    other: `${head} an interest in ${d.counterparty} ${on}`,
  };
  return kinds[d.kind];
}
