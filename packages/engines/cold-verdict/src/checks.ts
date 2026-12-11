import type { Handling } from './types';
import { numbersIn, unknownNumbers } from '@cg/kit';
import { readLogger } from './reader';
import type { Judgement } from './verdict';
import type { Kind, Mapping, Profile, Unit } from './types';

const KINDS: Kind[] = ['fridge', 'frozen', 'biologic', 'room', 'other'];

export type CheckResult = { ok: true } | { ok: false; reasons: string[] };

const VERDICT_WORDS = /\b(releas(?:e|ed|ing)|hold(?:ing)?|held|reject(?:ed|ing)?)\b/gi;
const BASE_WORD = (w: string): 'release' | 'hold' | 'reject' => (w.startsWith('releas') ? 'release' : w.startsWith('reject') ? 'reject' : 'hold');
const NOT_RELEASE = /\b(?:do not|don't|must not|should not|cannot|can not|may not|is not|not to|not yet|not)\s+(?:to\s+)?(?:be\s+|yet\s+)?releas(?:e|ed|ing)\b/gi;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DATE = /\b(?:\d{4}-\d\d-\d\d|\d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?: \d{4})?)\b/gi;

/** The ways to write a moment of the record. */
function written(ms: number): string[] {
  const iso = new Date(ms).toISOString();
  const [y, m, d] = [iso.slice(0, 4), Number(iso.slice(5, 7)), Number(iso.slice(8, 10))];
  const long = MONTHS[m - 1];
  const short = long.slice(0, 3);
  return [`${iso.slice(0, 10)} ${iso.slice(11, 16)}`, iso.slice(0, 10), `${d} ${long} ${y}`, `${d} ${short} ${y}`, `${d} ${long}`, `${d} ${short}`, iso.slice(11, 16)];
}

const WITHIN = /\bwithin (?:its |the |their )?(?:limits?|allowance|range|specification)\b/i;
const OK_WORDS = /\b(safe|approved|passed|cleared|acceptable|good to go|fit for (?:use|sale|distribution)|(?:may|can) be (?:shipped|distributed|dispensed|used|sold))\b/i;
/** "not acceptable" says the opposite */
const NOT_OK = /\bnot (?:safe|approved|passed|cleared|acceptable|good to go|fit for (?:use|sale|distribution))\b/gi;
const TOKEN = /\b[A-Z]{1,12}-\d+\b/g;
const ACRONYMS = /\b(FDA|EMA|WHO|SOP|ICH|USP|GMP|GDP|ISO)\b/g;
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The condition each rule states, and the rules whose own words may use it. A note may not name a condition of another rule. */
const CONDITIONS: [RegExp, number[], string][] = [
  [/\bdiscard/i, [3], 'discard'],
  [/\bno allowance\b|\bnot accepted\b/i, [2, 4], 'no allowance'],
  [/\bdoes not allow\b|\bnot allowed\b/i, [4], 'not allowed'],
  [/\bno readings\b|\bno data\b/i, [5], 'no readings'],
  [/\bover (?:its|the) allowance\b/i, [6], 'over the allowance'],
];

/**
 * The checks of `save_note`: every number is one of the code's result, the verdict word and the rule are the code's,
 * and every source named is one the profile holds. The lot, the ticket and the profile's own source are the app's
 * own words and do not count as numbers.
 */
export function checkNote(text: string, j: Judgement, profile: Profile | null, known: { lot?: string; ticket?: string; decision?: string; lotRejected?: { ticket: string; by: string } } = {}): CheckResult {
  const reasons: string[] = [];
  const a = j.analysis;

  // the app's own words: the lot, the ticket and the tokens of the source, as written
  let t = text;
  for (const k of [known.lot, known.ticket, profile?.product]) if (k) t = t.replace(new RegExp(esc(k), 'gi'), ' ');
  // a person's earlier rejection of this lot is a fact of the record and may be told
  if (known.lotRejected) {
    for (const k of [known.lotRejected.ticket, known.lotRejected.by]) if (k) t = t.replace(new RegExp(esc(k), 'gi'), ' ');
    t = t.replace(/\b(?:was|has been|had been|is|stands)\s+(?:already\s+|earlier\s+|previously\s+)?rejected\b|\brejected lot\b/gi, ' ');
  }
  // "version 2" of the allowance in use is a fact; so is asking a person to release or reject
  if (profile) t = t.replace(new RegExp(`\\bversion ${profile.version}\\b`, 'gi'), ' ');
  t = t.replace(/\b(?:release or reject|reject or release|release or to reject)\b/gi, ' ');
  // a fact of the allowance passes only when written as that fact: the label range as a range, an overage as "over"
  if (profile) {
    const { min, max } = profile.labelRange;
    t = t.replace(new RegExp(`(?<![\\d.])${esc(String(min))}\\s*(?:to|-|and)\\s*${esc(String(max))}(?![\\d.])`, 'gi'), ' ');
    for (const b of profile.bands) {
      const over = b.hours === null ? 0 : (j.ledgerAfter[b.id] ?? 0) - b.hours;
      if (over <= 0) continue;
      for (const n of new Set([Number(over.toFixed(2)), Number(over.toFixed(1))])) t = t.replace(new RegExp(`(?<![\\d.])${esc(String(n))}\\s+hours?\\s+(?:over|above|past|more than)\\b`, 'gi'), ' ');
    }
  }
  // identifiers of the profile's own source, such as SL-0417, are the app's own words. Bare numbers are not.
  const sourceTokens = (profile?.source ?? '').match(/[A-Za-z][A-Za-z0-9-]*\d[A-Za-z0-9-]*/g) ?? [];
  for (const tok of sourceTokens) t = t.split(tok).join(' ');
  // "no reading above 40 degrees" is the rule's own sentence, true only when there was none
  if (!a?.above40) t = t.replace(/\bno readings? (?:was |were )?above 40(?: degrees)?\b/gi, ' ');
  // the names of the bands are the allowance's own words
  for (const b of [...(profile?.bands ?? [])].sort((x, y) => y.name.length - x.name.length)) t = t.replace(new RegExp(esc(b.name), 'gi'), ' ');
  // the dates of the source and of the excursions are facts of the record, not made up numbers
  const dates = [...(profile?.source.match(DATE) ?? []), ...(a?.excursions ?? []).flatMap((e) => [...written(e.start), ...written(e.end)])];
  for (const d of dates.sort((x, y) => y.length - x.length)) t = t.replace(new RegExp(`(?<![\\d:-])${esc(d)}(?![\\d:-])`, 'gi'), ' ');

  // the rule that decided, and no other
  const ruleNo = j.verdict.ruleNo;
  const label = j.verdict.ruleLabel ?? String(ruleNo);
  for (const m of t.matchAll(/\brule\s+(\d+)([a-d])?\b/gi)) {
    if (Number(m[1]) !== ruleNo) reasons.push(`The text says rule ${m[1]}${m[2] ?? ''}, but the rule that decided is ${label}`);
    else if (m[2] && `${m[1]}${m[2].toLowerCase()}` !== label) reasons.push(`The text says rule ${m[1]}${m[2]}, but the part that decided is ${label}`);
    else if (!m[2] && label !== String(ruleNo)) reasons.push(`The text says rule ${m[1]}. Write the exact label: rule ${label}`);
  }
  for (const [re, rules, label] of CONDITIONS) {
    if (re.test(t) && !rules.includes(ruleNo)) reasons.push(`The text says "${label}", but the rule that decided is ${ruleNo}`);
  }

  // numbers: only the code's result
  const allowed: number[] = [ruleNo];
  const take = (s: string) => allowed.push(...numbersIn(s));
  take(j.verdict.words); take(j.verdict.headline); take(j.numberLine); take(j.verdict.rule);
  allowed.push(...Object.values(j.ledgerAfter));
  if (profile?.totalHours !== undefined) allowed.push(profile.totalHours, Object.values(j.ledgerAfter).reduce((x, y) => x + y, 0));
  for (const b of profile?.bands ?? []) if (b.maxStretchHours !== undefined) allowed.push(b.maxStretchHours, j.stretchAfter?.[b.id] ?? 0);
  if (profile?.handling) allowed.push(j.outAfter?.times ?? 0, ...(profile.handling.useWithinHours === undefined ? [] : [profile.handling.useWithinHours, profile.handling.useWithinHours / 24]));
  if (a) {
    allowed.push(a.excursions.length, a.n, a.peak, a.lowest, a.mean, a.heat.value, a.spanHours);
    // a zero is a result only when the code says so in its own words
    if (a.above40 > 0) allowed.push(a.above40, 40);
    if (a.noData.minutes > 0) allowed.push(a.noData.minutes);
    for (const e of a.excursions) allowed.push(e.hours, e.peak, e.low);
    for (const h of Object.values(a.hoursByBand)) allowed.push(h);
  }
  for (const n of unknownNumbers(t, allowed, 0.011)) reasons.push(`The text says ${n}, which is not in the result of the code`);

  const word = j.verdict.verdict;
  // "do not release" agrees with a hold or a reject, and contradicts a release
  if (word === 'release' && new RegExp(NOT_RELEASE.source, 'i').test(t)) reasons.push('The text says not to release, but the verdict of the code is release');
  const said = new Set((t.replace(NOT_RELEASE, ' ').match(VERDICT_WORDS) ?? []).map((w) => BASE_WORD(w.toLowerCase())));
  // what a person then decided may be told, as it was decided
  if (known.decision === 'rejected') said.delete('reject');
  if (known.decision === 'released') said.delete('release');
  for (const w of said) if (w !== word) reasons.push(`The text says "${w}", but the verdict of the code is ${word === 'cannot-judge' ? 'cannot judge' : word}`);
  if (word !== 'release' && WITHIN.test(t)) reasons.push('The text says the lot is within its limits, but the verdict of the code is not release');
  if (word !== 'release') { const m = OK_WORDS.exec(t.replace(NOT_OK, ' ')); if (m) reasons.push(`The text says "${m[1].toLowerCase()}", but the verdict of the code is ${word === 'cannot-judge' ? 'cannot judge' : word}`); }

  // sources: only what the profile holds
  const source = profile?.source ?? '';
  for (const tok of t.match(TOKEN) ?? []) if (!source.toLowerCase().includes(tok.toLowerCase())) reasons.push(`The text names ${tok}, which the profile does not hold`);
  for (const ac of new Set(t.match(ACRONYMS) ?? [])) if (!source.includes(ac)) reasons.push(`The text names ${ac}, which the profile does not hold`);
  return reasons.length ? { ok: false, reasons } : { ok: true };
}

/** The check of `propose_columns`: the columns must give rising times and temperatures between -100 and 100. */
export function checkColumnMapping(text: string, mapping: Mapping, unit: Unit, dayFirst?: boolean): string | null {
  const r = readLogger(text, { mapping, unit, dayFirst });
  if (r.ok) return null;
  if (r.code === 'not-rising') return 'These columns do not give rising times.';
  return r.reason.replace(/^Cannot judge: /, '').replace(/^./, (c) => c.toUpperCase());
}

export interface ProfileProposal {
  handling?: Handling;
  totalHours?: number;
  product: string;
  kind: string;
  labelRange: { min: number; max: number };
  source: string;
  bands: { name: string; lo: number | null; hi: number | null; hours?: number | null; notAllowed?: boolean; maxStretchHours?: number }[];
}

/** The check of `propose_profile`: a band needs its hours, the profile needs its source. */
export function checkProfileProposal(p: ProfileProposal): CheckResult {
  const reasons: string[] = [];
  if (!p.product?.trim()) reasons.push('The profile has no product name');
  if (!(KINDS as string[]).includes(p.kind)) reasons.push(`The kind "${p.kind}" is not one of ${KINDS.join(', ')}`);
  if (p.bands.length === 0) reasons.push('The profile has no bands');
  if (p.totalHours !== undefined && !(Number.isFinite(p.totalHours) && p.totalHours > 0)) reasons.push('The total of hours over all bands must be above 0');
  const h = p.handling;
  if (h?.useWithinHours !== undefined && !(Number.isFinite(h.useWithinHours) && h.useWithinHours > 0)) reasons.push('The days to use it within must be above 0');
  if (h?.outMinutes !== undefined && !(Number.isFinite(h.outMinutes) && h.outMinutes >= 0)) reasons.push('The shortest stretch counted as taken out must be 0 minutes or more');
  if (!(p.labelRange.min < p.labelRange.max)) reasons.push('The label range must run from a lower to a higher temperature');
  if (!p.source?.trim()) reasons.push('The profile has no source. Name the maker document that gives these limits');
  for (const b of p.bands) {
    if (!b.notAllowed && (b.hours === null || b.hours === undefined || !Number.isFinite(b.hours))) reasons.push(`The band "${b.name}" has no hours`);
    else if (!b.notAllowed && (b.hours as number) <= 0) reasons.push(`The band "${b.name}" has hours that are not above 0`);
    if (b.lo !== null && b.hi !== null && b.lo >= b.hi) reasons.push(`The band "${b.name}" runs the wrong way round`);
    if (b.maxStretchHours !== undefined && !(Number.isFinite(b.maxStretchHours) && b.maxStretchHours > 0)) reasons.push(`The longest stretch of the band "${b.name}" must be above 0`);
  }
  // each temperature outside the label range belongs to one band at most
  const lower = (x: number | null) => (x === null ? -Infinity : x);
  const upper = (x: number | null) => (x === null ? Infinity : x);
  const meet = (a: { lo: number | null; hi: number | null }, lo: number, hi: number) => Math.max(lower(a.lo), lo) < Math.min(upper(a.hi), hi);
  p.bands.forEach((a, i) => {
    if (p.labelRange.min < p.labelRange.max && meet(a, p.labelRange.min, p.labelRange.max)) reasons.push(`The band "${a.name}" reaches into the label range`);
    for (const b of p.bands.slice(i + 1)) if (meet(a, lower(b.lo), upper(b.hi))) reasons.push(`The bands "${a.name}" and "${b.name}" overlap`);
  });
  return reasons.length ? { ok: false, reasons } : { ok: true };
}

export interface Hold { id: string; ticket: string; lot: string; status: 'waiting' | 'released' | 'rejected'; decidedBy?: string; reason?: string; decidedOn?: string }

/** A hold is decided by a named quality person, with a written reason, once. */
export function decideHold(
  hold: Hold,
  d: { by: string; decision: 'release' | 'reject'; reason: string; on?: string },
  qualityPeople: string[],
): { ok: true; hold: Hold } | { ok: false; reason: string } {
  if (hold.status !== 'waiting') return { ok: false, reason: 'This hold was decided already.' };
  if (!d.by.trim()) return { ok: false, reason: 'Name the person who decides.' };
  if (!qualityPeople.some((p) => p.toLowerCase() === d.by.trim().toLowerCase())) return { ok: false, reason: `${d.by} is not on the list of quality people.` };
  if (!d.reason.trim()) return { ok: false, reason: 'Write the reason for the decision.' };
  if (d.decision !== 'release' && d.decision !== 'reject') return { ok: false, reason: 'The decision is release or reject.' };
  return { ok: true, hold: { ...hold, status: d.decision === 'release' ? 'released' : 'rejected', decidedBy: d.by.trim(), reason: d.reason.trim(), decidedOn: d.on } };
}
