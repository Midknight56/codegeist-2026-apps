import { runChecks, refusal, unknownNumbers, type Check } from '@cg/kit';
import type { Cell } from './stats';
import { cellKey } from './table';
import { one } from './text';

export type SignalState = 'new' | 'known' | 'dismissed';
export interface SignalRecord { state: SignalState; since: string; dismissedReason?: string; workItem?: string }
export type SignalBook = Record<string, SignalRecord>;

/** Cells that are hot now and not yet in the book. Each opens exactly one work item, once. */
export function newSignals(book: SignalBook, cells: Cell[]): Cell[] {
  return cells.filter((c) => (c.state === 'hot' || c.state === 'only_here') && !(cellKey(c.row, c.col) in book));
}

export function updateBook(book: SignalBook, cells: Cell[], today: string): SignalBook {
  const out: SignalBook = { ...book };
  // marked as seen: from now on it is a known result
  for (const c of newSignals(book, cells)) out[cellKey(c.row, c.col)] = { state: 'known', since: today };
  return out;
}

export function markWorkItem(book: SignalBook, key: string, workItem: string): SignalBook {
  const r = book[key];
  return r ? { ...book, [key]: { ...r, workItem, state: r.state === 'new' ? 'known' : r.state } } : book;
}

export function dismiss(book: SignalBook, key: string, reason: string, today: string): { ok: true; book: SignalBook } | { ok: false; refusal: string } {
  if (!reason.trim()) return { ok: false, refusal: refusal(['A reason is needed to dismiss a signal']) };
  const r = book[key];
  if (!r) return { ok: false, refusal: refusal(['That signal is not in the book']) };
  return { ok: true, book: { ...book, [key]: { ...r, state: 'dismissed', since: today, dismissedReason: reason.trim() } } };
}

/** A dismissed result comes back as a known one. */
export function restore(book: SignalBook, key: string, today: string): SignalBook {
  const r = book[key];
  return r ? { ...book, [key]: { state: 'known', since: today, ...(r.workItem ? { workItem: r.workItem } : {}) } } : book;
}

/**
 * The numbers a note about a cell may use: its own counts and totals (exact), and its ratio, range and chi-squared as the screen
 * shows them (one place, or two places). Nothing else: a number that is only close to one of these is refused.
 */
export function allowedNumbers(c: Cell): number[] {
  const out = [c.a, c.b, c.c, c.d, c.rowTotal, c.otherTotal, c.a + c.b + c.c + c.d, c.a + c.b, c.c + c.d];
  const shown = (x: number) => out.push(x, Number(one(x)), Number(x.toFixed(2)));
  if (c.ratio !== null && Number.isFinite(c.ratio)) shown(c.ratio);
  if (c.range) { shown(c.range.low); shown(c.range.high); }
  if (c.chi !== null && Number.isFinite(c.chi)) shown(c.chi);
  // the shares as the bars show them, and the name of the range
  if (c.rowTotal) shown((c.a / c.rowTotal) * 100), out.push(Math.round((c.a / c.rowTotal) * 100));
  if (c.otherTotal) shown((c.b / c.otherTotal) * 100), out.push(Math.round((c.b / c.otherTotal) * 100));
  out.push(95);
  return out;
}

/** Takes a name out of a text only where it stands alone ("5.2" in "in 5.2."), never inside a longer number ("195.2"). */
export function withoutName(text: string, name: string): string {
  if (!name) return text;
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(String.raw`(?<![A-Za-z0-9.])${esc}(?![A-Za-z0-9]|\.[0-9])`, 'g'), ' ');
}

/**
 * Takes a release's name out before the numbers are checked. A name that is itself a number ("5.1") stays where it is used as a
 * quantity ("5.1 times", "ratio is 5.1", "5.1%"), so it is checked like any other number.
 */
export function withoutNameAsName(text: string, name: string): string {
  if (!name) return text;
  if (!/^\d+(\.\d+)?$/.test(name)) return withoutName(text, name);
  const esc = name.replace(/\./g, '\\.');
  return text.replace(new RegExp(String.raw`(?<![A-Za-z0-9.])${esc}(?![A-Za-z0-9]|\.[0-9])`, 'g'), (hit, at: number, all: string) => {
    const after = all.slice(at + hit.length);
    const before = all.slice(0, at);
    const quantity = /^\s*(times\b|x\b|\u00d7|%|percent\b|-?\s?fold\b)/i.test(after)
      || /\b(ratio|chi[- ]?squared|chi|score|factor|range)\s*(is|of|was|at|:|=)?\s*$/i.test(before)
      || /\brange\s+\d[\d.]*\s*to\s*$/i.test(before);
    return quantity ? hit : ' ';
  });
}

/** The checks of the action "write a note for the work item": every number in the text must be one of the cell's own. */
/** Words that say the opposite of the verdict, and numbers written as words (only digits can be checked). */
const SAYS_NOT_OVER = /\b(not (worse|over|above|a problem|more)|within (its )?(fair )?share|(under|below) (its )?(fair )?share|no problem|nothing to do|close this|just bigger|only bigger|false alarm)\b/i;
const SAYS_OVER = /(?<!\bnot )\b((over|above) (its |their )?(fair )?share|worse|spik(e|ing)|roll(ing)? ?back)\b/i;
const NUMBER_WORDS = /\b(twice|doubled|doubles|double (the|as)|triple[ds]?|(two|three|four|five|six|seven|eight|nine|ten) (times|as many|fold))\b/i;

export function noteChecks(c: Cell, otherNames: string[] = []): Check<string>[] {
  const over = c.state === 'hot' || c.state === 'only_here';
  return [
    (t) => (t.trim() ? null : 'The note is empty'),
    // a part of the note that names only another release is about that one, not about this cell
    (t) => (over && t.split(/[,;]|[.!?](?=\s|$)|\bbut\b/i).some((part) => SAYS_NOT_OVER.test(part) && (withoutName(part, c.row) !== part || !otherNames.some((n) => withoutName(part, n) !== part))) ? `The note says it is not worse, but this cell is above its fair share (${c.row}, ${c.col})` : null),
    (t) => (!over && SAYS_OVER.test(t) ? `The note says it is worse, but this cell is not above its fair share (${c.row}, ${c.col})` : null),
    (t) => (NUMBER_WORDS.test(t) ? 'Write numbers as digits, so they can be checked against the cell' : null),
    (t) => {
      // numbers inside the cell's name (a version like "5.2") are part of the name, not claims
      const stripped = [c.row, c.col, ...otherNames].reduce(withoutNameAsName, t);
      // only the cell's own numbers, exactly as shown; any other number is refused
      const bad = unknownNumbers(stripped, allowedNumbers(c), 1e-9);
      return bad.length ? `The note holds ${bad.length === 1 ? 'a number' : 'numbers'} that ${bad.length === 1 ? 'is' : 'are'} not in the cell: ${bad.join(', ')}. The cell says: ${cellNumberLine(c)}` : null;
    },
  ];
}
export const cellNumberLine = (c: Cell) => `${c.a} of ${c.rowTotal} here, ${c.b} of ${c.otherTotal} elsewhere${c.ratio !== null && Number.isFinite(c.ratio) ? `, ratio ${one(c.ratio)}` : ''}`;

export function checkNote(c: Cell, text: string, otherNames: string[] = []): { ok: true } | { ok: false; refusal: string; reasons: string[] } {
  const r = runChecks(text, noteChecks(c, otherNames));
  return r.ok ? r : { ok: false, refusal: refusal(r.reasons), reasons: r.reasons };
}

/** The action "propose a kind": the kind must be in the team's list. */
export function checkKind(kind: string, list: string[]): string | null {
  return list.some((k) => k.toLowerCase() === kind.trim().toLowerCase()) ? null : `"${kind}" is not one of the kinds of problem in your list (${list.join(', ')})`;
}
