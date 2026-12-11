import { appearedWindow, type Stretch } from './when';
import { markLabel } from './marks';
import { isIsoDate } from './dates';
import { countLoan } from './returncheck';
import type { Loan } from './types';

export type CheckResult = { ok: true } | { ok: false; reasons: string[] };

/** Any id that looks like one of ours: letters, a dash, digits, and an optional mark part. */
const GENERIC_ID = /\b[A-Za-z]{1,6}(?:-\d+)+(?:-[A-Za-z]\d+)?\b/g;
const ISO_DATE = /\d{4}-\d{2}-\d{2}/g;
/** "18 November 2026", "18 Nov", and a year on its own. */
const WRITTEN_DATE = /\b\d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?: (?:19|20)\d\d)?\b|\b(?:19|20)\d\d\b/g;
const NO_DAMAGE = [
  /\bno new damage\b/i, /\bno damage\b/i, /\bundamaged\b/i, /\bsame condition\b/i, /\bno (?:new )?(?:marks|changes)\b/i,
  /\bcame back in (?:good|perfect|the same)\b/i, /\bwithout (?:any )?(?:new )?(?:damage|harm|change)\b/i, /\bno (?:new )?harm\b/i,
  /\b(?:returned|came (?:back|home)|arrived) (?:just |exactly )?as (?:it|they) (?:left|went)\b/i, /\bnothing new\b/i, /\bintact\b/i, /\bunharmed\b/i, /\bzero (?:new )?(?:damage|marks|changes)\b/i, /\bnone (?:was |were )?damaged\b/i, /\bnothing (?:has )?changed\b/i,
  /\bin the condition (?:it|they) (?:left|went)\b/i, /\bin (?:good|fine|excellent|perfect) (?:order|condition|shape)\b/i, /\bno change in (?:the )?condition\b/i,
  /\bcondition (?:is|was|remains) (?:unchanged|the same)\b/i, /\bnothing (?:was )?(?:harmed|damaged)\b/i, /\bdamage was not (?:found|seen)\b/i, /\beverything (?:is|was) (?:fine|ok|okay|in order)\b/i,
];

/** The marks that count as new damage: every changed mark, and every new mark not decided as "missed at departure". */
export function newDamage(loan: Loan): number {
  let n = 0;
  for (const o of loan.objects) {
    for (const e of Object.values(o.returnCheck?.entries ?? {})) if (e.state === 'changed') n++;
    for (const m of o.returnCheck?.newMarks ?? []) if (m.decision !== 'missed-at-departure') n++;
  }
  return n;
}

export function allMarkIds(loan: Loan): Set<string> {
  const ids = new Set<string>();
  for (const o of loan.objects) {
    ids.add(o.number);
    for (const m of o.marks) ids.add(m.id);
    for (const m of o.returnCheck?.newMarks ?? []) ids.add(m.id);
  }
  return ids;
}

/** The summary the code writes from the record. */
export function summaryFromRecord(loan: Loan): string {
  const c = countLoan(loan);
  const changed: string[] = [];
  const added: string[] = [];
  for (const o of loan.objects) {
    for (const [id, e] of Object.entries(o.returnCheck?.entries ?? {})) if (e.state === 'changed') changed.push(id);
    for (const m of o.returnCheck?.newMarks ?? []) added.push(m.id);
  }
  const tail = [changed.length ? `Changed: ${changed.join(', ')}.` : '', added.length ? `New: ${added.join(', ')}.` : ''].filter(Boolean).join(' ');
  return tail ? `${c.line} ${tail}` : c.line;
}

type Label = 'objectsUnharmed' | 'objectsNew' | 'objectsChanged' | 'objects' | 'atDeparture' | 'asBefore' | 'changed' | 'newMarks' | 'notYetSeen' | 'unaccounted' | 'mm';
const UNHARMED = '(?:(?:had|have|has|with|show(?:s|ed)?)\\s+no\\s+(?:new\\s+)?(?:marks?|damage|changes?)|(?:(?:are|were)\\s+|(?:came|returned)\\s+(?:(?:back|home)\\s+)?)?(?:unchanged|as before|undamaged))';
/** "10 objects had no new marks" counts those ten; it does not say that nothing was damaged. */
const COUNTED_UNHARMED = new RegExp(`\\d+\\s+objects?\\s+${UNHARMED}`, 'gi');
const LABELS: [Label, RegExp][] = [
  ['objectsUnharmed', new RegExp(`^\\s*objects?\\s+${UNHARMED}`)],
  ['mm', /^\s*mm\b/],
  ['objectsNew', /^\s*objects?\s+(?:(?:had|have|has|with|show(?:s|ed)?)\s+)(?:a\s+)?new\s+marks?/],
  ['objectsChanged', /^\s*objects?\s+(?:(?:had|have|has|with|show(?:s|ed)?)\s+)(?:a\s+)?(?:changed\s+marks?|changes?)/],
  ['objects', /^\s*objects?\b/],
  ['atDeparture', /^\s*(?:marks?\s+)?(?:at departure|before it left)/],
  ['notYetSeen', /^\s*(?:marks?\s+)?(?:(?:are|is|were|was)\s+)?(?:still\s+)?not (?:yet )?seen/],
  ['unaccounted', /^\s*(?:marks?\s+)?(?:(?:are|is)\s+)?(?:still\s+)?(?:not (?:yet )?accounted|open\b|outstanding|waiting)/],
  ['asBefore', /^\s*(?:(?:marks?|objects?)\s+)?(?:(?:are|is|were|was)\s+)?(?:as before|unchanged|the same)/],
  ['changed', /^\s*(?:marks?\s+)?(?:(?:are|is|were|was)\s+)?changed/],
  ['newMarks', /^\s*(?:new\b|marks?\s+(?:(?:are|were)\s+)?new\b)/],
];
const LABEL_WORDS: Record<Label, string> = {
  objectsUnharmed: 'objects with no new damage',
  objectsNew: 'objects with new marks', objectsChanged: 'objects with changed marks', objects: 'objects', atDeparture: 'marks at departure', asBefore: 'as before', changed: 'changed', newMarks: 'new marks',
  notYetSeen: 'not yet seen', unaccounted: 'not yet accounted for', mm: 'mm',
};

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "five new marks" is read as "5 new marks". A number word that counts nothing ("one of the crates") is left alone. */
function asDigits(text: string): string {
  return text.replace(new RegExp(`\\b(${NUMBER_WORDS.join('|')})\\b`, 'gi'), (word, w: string, at: number) => {
    const rest = text.slice(at + word.length).split(/[.;]|\d/)[0];
    return LABELS.some(([, re]) => re.test(rest)) ? String(NUMBER_WORDS.indexOf(w.toLowerCase())) : word;
  });
}

/** Every date the record holds, as 2026-11-18. */
const recordDates = (loan: Loan): Set<string> => new Set(JSON.stringify(loan).match(ISO_DATE) ?? []);

/** The dates a text names that the record does not hold. */
function strangeDates(text: string, loan: Loan): string[] {
  const known = [...recordDates(loan)];
  const bad: string[] = [];
  for (const d of text.match(ISO_DATE) ?? []) if (!known.includes(d)) bad.push(d);
  for (const w of text.match(WRITTEN_DATE) ?? []) {
    const m = /^(\d{1,2}) ([A-Za-z]+)(?: (\d{4}))?$/.exec(w);
    if (!m) { if (!known.some((k) => k.startsWith(w))) bad.push(w); continue; }
    const tail = `-${String(MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    if (!known.some((k) => k.endsWith(tail) && (!m[3] || k.startsWith(m[3])))) bad.push(w);
  }
  return bad;
}

/** What each count of the record says, for the whole loan or for one object of it. */
function countsOf(loan: Loan): Record<Exclude<Label, 'mm'>, number> {
  const c = countLoan(loan);
  return {
    objectsUnharmed: loan.objects.filter((o) => newDamage({ ...loan, objects: [o] }) === 0).length,
    objectsNew: loan.objects.filter((o) => (o.returnCheck?.newMarks.length ?? 0) > 0).length,
    objectsChanged: loan.objects.filter((o) => Object.values(o.returnCheck?.entries ?? {}).some((e) => e.state === 'changed')).length,
    objects: c.objects, atDeparture: c.atDeparture, asBefore: c.asBefore, changed: c.changed, newMarks: c.newMarks, notYetSeen: c.notYetSeen, unaccounted: c.unaccounted,
  };
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Words that put damage on one stretch of the journey, and the stretches such words allow. */
const PLACED: [RegExp, Stretch[]][] = [
  [/\b(?:on (?:the|its) (?:way|journey) (?:back|home)|on the way home|return (?:journey|trip|transit|leg)|while coming back)\b/i, ['back']],
  [/\b(?:on (?:the|its) way (?:to the borrower|out|there)|outbound|(?:journey|transit) (?:to the borrower|out))\b/i, ['out']],
  [/\b(?:while the borrower had|at the borrower'?s?|while (?:it was )?on display|on display at|in the borrower'?s? (?:care|custody|hands|gallery)|while on loan at|during (?:the )?(?:display|exhibition))\b/i, ['borrower']],
  [/\b(?:in transit|during (?:transport|shipping)|while travelling|in the crate)\b/i, ['out', 'back']],
];
const DAMAGE_WORD = /\b(?:marks?|damaged?|chip(?:ped)?|scratch(?:ed)?|crack(?:ed)?|loss|stain(?:ed)?|dent(?:ed)?|lifting|appeared|happened|occurred|caused)\b/i;

/** A sentence that says where damage happened must agree with who looked and when. */
function strangePlaces(text: string, loan: Loan): string[] {
  const reasons: string[] = [];
  for (const sentence of text.split(/(?<=[.!?;])\s+/)) {
    if (!DAMAGE_WORD.test(sentence)) continue;
    const low = sentence.toLowerCase();
    const named = loan.objects.filter((o) => low.includes(o.number.toLowerCase()));
    for (const [re, allowed] of PLACED) {
      const said = re.exec(sentence)?.[0];
      if (!said) continue;
      for (const o of named.length ? named : loan.objects) {
        const ids = [...o.marks.map((m) => m.id), ...(o.returnCheck?.newMarks ?? []).map((m) => m.id)];
        const wrong = ids.map((id) => ({ id, w: appearedWindow(o, id) })).find(({ w }) => w && !(w.stretches.length === 1 && allowed.includes(w.stretches[0])));
        if (wrong) { reasons.push(`The text places damage ${said.toLowerCase()}, but the record places ${markLabel(o, wrong.id)}: ${wrong.w!.where}`); break; }
      }
    }
  }
  return reasons;
}

/**
 * The checks of `save_summary`: every count is the count of what it says, every id named is on the loan, and
 * "no new damage" is refused while new or changed marks are on record.
 */
export function checkSummary(text: string, loan: Loan): CheckResult {
  const reasons: string[] = [];
  const known = allMarkIds(loan);
  known.add(loan.reference);
  // an object number may hold a year or a slash, such as 1994/12
  for (const o of loan.objects) { known.add(o.number); if (o.crate) known.add(o.crate); }
  // the work items the loan's papers are on, and those opened for marks, are part of the record
  for (const p of loan.papers ?? []) known.add(p.workItem);
  for (const o of loan.objects) for (const x of [...Object.values(o.returnCheck?.entries ?? {}), ...(o.returnCheck?.newMarks ?? [])]) if (x.workItem) known.add(x.workItem);
  const knownLower = new Set([...known].map((k) => k.toLowerCase()));

  // ids of any shape: a known one is fine, any other is refused
  for (const tok of text.match(GENERIC_ID) ?? []) {
    if (!knownLower.has(tok.toLowerCase())) reasons.push(`The text names ${tok}, which is not on this loan`);
  }
  // what names a thing on the record is taken out whole before dates are looked for
  const unnamed = [...known].sort((x, y) => y.length - x.length).reduce((t, k) => t.replace(new RegExp(`(?<![\\w-])${esc(k)}(?![\\w-])`, 'gi'), ' '), text);
  for (const d of strangeDates(unnamed, loan)) reasons.push(`The text says ${d}, which is not a date on this loan's record`);

  const whole = countsOf(loan);
  const sizes = new Set<number>();
  for (const o of loan.objects) {
    for (const m of o.marks) sizes.add(m.sizeMm);
    for (const m of o.returnCheck?.newMarks ?? []) sizes.add(m.sizeMm);
  }
  // a sentence about one object is checked against that object's counts
  for (const sentence of text.split(/(?<=[.!?;])\s+/)) {
    const low = sentence.toLowerCase();
    const named = loan.objects.filter((o) => new RegExp(`(?<![\\w-])${esc(o.number.toLowerCase())}(?![\\w-]|-)`).test(low) || [...o.marks, ...(o.returnCheck?.newMarks ?? [])].some((m) => low.includes(m.id.toLowerCase())));
    const one = named.length === 1 ? named[0] : null;
    const expected = one ? countsOf({ ...loan, objects: [one] }) : whole;
    // whole ids go first: an invented mark of a real object must not leave its digits behind
    let t = sentence.replace(GENERIC_ID, ' ');
    for (const k of [...known].sort((x, y) => y.length - x.length)) t = t.replace(new RegExp(esc(k), 'gi'), ' ');
    t = asDigits(t.replace(ISO_DATE, ' ').replace(WRITTEN_DATE, ' '));
    for (const m of t.matchAll(/\d+(?:\.\d+)?/g)) {
      const n = Number(m[0]);
      const after = t.slice((m.index ?? 0) + m[0].length);
      const rest = after.split(/[.;]|\d/)[0];
      const hit = LABELS.find(([, re]) => re.test(rest));
      if (!hit) { reasons.push(`The text says ${n} without saying what it counts`); continue; }
      const label = hit[0];
      if (label === 'mm') { if (!sizes.has(n)) reasons.push(`The text says ${n} mm, which is not the size of a mark on this loan`); continue; }
      const mine = label === 'objects' || label === 'objectsNew' || label === 'objectsChanged' || label === 'objectsUnharmed' ? whole : expected;
      if (n !== mine[label]) reasons.push(`The text says ${n} ${LABEL_WORDS[label]}${one && mine === expected ? ` of ${one.number}` : ''}, but the record says ${mine[label]}`);
    }
  }
  // "same condition" about named objects that came back unharmed is true; about the loan, it is not
  const harmed = new Set(loan.objects.filter((o) => newDamage({ ...loan, objects: [o] }) > 0).map((o) => o.number.toLowerCase()));
  const claimsAll = text.split(/(?<=[.!?;])\s+/).some((sentence) => {
    if (!NO_DAMAGE.some((re) => re.test(asDigits(sentence).replace(COUNTED_UNHARMED, ' ')))) return false;
    const about = loan.objects.filter((o) => sentence.toLowerCase().includes(o.number.toLowerCase()));
    return about.length === 0 || about.some((o) => harmed.has(o.number.toLowerCase()));
  });
  reasons.push(...strangePlaces(text, loan));
  if (newDamage(loan) > 0 && claimsAll) {
    reasons.push('The text says there is no new damage, but new or changed marks are on record');
  }
  return reasons.length ? { ok: false, reasons } : { ok: true };
}

/** The checks of `propose_loan_fields`: the dates are dates, and the end is not before the start. */
export function checkLoanFields(f: { start?: string; end?: string }): CheckResult {
  const reasons: string[] = [];
  if (f.start !== undefined && !isIsoDate(f.start)) reasons.push(`The start date "${f.start}" is not a date`);
  if (f.end !== undefined && !isIsoDate(f.end)) reasons.push(`The end date "${f.end}" is not a date`);
  if (f.start && f.end && isIsoDate(f.start) && isIsoDate(f.end) && f.end < f.start) reasons.push('The end is before the start');
  return reasons.length ? { ok: false, reasons } : { ok: true };
}
