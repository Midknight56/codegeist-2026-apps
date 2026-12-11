// Which date counts (plan 6.2). The trap: `isMaintained` is true for Node.js 20 while its end date has passed.
// So `isMaintained` is never read here. The decision uses `eolFrom` against the "as of" day.
import type { Release } from './types';

export type EndKind = 'eol' | 'eoes' | 'typed' | 'none';
export interface SupportEnd {
  /** "YYYY-MM-DD", or null when no date is published */
  date: string | null;
  kind: EndKind;
  /** the list says the release is over but gives no date */
  endedUndated: boolean;
  /** for display: fixes only from this date */
  fixesOnlyFrom: string | null;
  note: string;
}

export interface EndOptions {
  /** the team pays for extended support, so the extended date counts when there is one */
  paidExtended?: boolean;
  /** a date typed by a person for a product with no public date */
  typed?: { date: string; source: string };
}

export function supportEnd(r: Release | undefined, o: EndOptions = {}): SupportEnd {
  if (!r) {
    if (o.typed) return { date: o.typed.date, kind: 'typed', endedUndated: false, fixesOnlyFrom: null, note: `Date typed by a person. Source: ${o.typed.source}` };
    return { date: null, kind: 'none', endedUndated: false, fixesOnlyFrom: null, note: 'No release found, so no date published.' };
  }
  if (o.paidExtended && r.eoesFrom) {
    return { date: r.eoesFrom, kind: 'eoes', endedUndated: false, fixesOnlyFrom: r.eoasFrom, note: 'Paid extended support date. Your team marked this component as paying for it.' };
  }
  if (r.eolFrom) return { date: r.eolFrom, kind: 'eol', endedUndated: false, fixesOnlyFrom: r.eoasFrom, note: 'End of security support, as published by the maker.' };
  if (o.typed) return { date: o.typed.date, kind: 'typed', endedUndated: false, fixesOnlyFrom: r.eoasFrom, note: `Date typed by a person. Source: ${o.typed.source}` };
  // eolFrom is null: "the date is not known". It never reads as fine.
  const over = r.isEol === true;
  return {
    date: null,
    kind: 'none',
    endedUndated: over,
    fixesOnlyFrom: r.eoasFrom,
    note: over ? 'The list says this release is over, but gives no date.' : 'No date published.',
  };
}

// ---------- days ----------
const MS_DAY = 86_400_000;
/** A real calendar day written as YYYY-MM-DD. "2027-02-30" and "2026-04-30junk" are not. */
export function isIsoDate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
export const dayOf = (d: string | Date): number => {
  const iso = typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10);
  return Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / MS_DAY;
};
export const daysBetween = (from: string | Date, to: string | Date): number => dayOf(to) - dayOf(from);
export const addDays = (d: string, n: number): string => new Date((dayOf(d) + n) * MS_DAY).toISOString().slice(0, 10);
