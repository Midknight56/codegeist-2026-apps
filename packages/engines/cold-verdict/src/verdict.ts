import { sha256Hex } from '@cg/kit';
import { analyse, isNotAllowed, phrase, type Analysis } from './analysis';
import type { ReadResult } from './reader';
import type { Ledger, Profile } from './types';

export type VerdictWord = 'release' | 'hold' | 'reject' | 'cannot-judge';

export interface Verdict {
  verdict: VerdictWord;
  /** the one rule that decided, 1 to 7 */
  ruleNo: number;
  /** the number, with a letter for the parts of rule 6: 6a, 6b, 6c, 6d */
  ruleLabel: string;
  words: string;
  rule: string;
  headline: string;
}

export interface Judgement {
  verdict: Verdict;
  analysis?: Analysis;
  /** the lot's ledger after this record: hours in each band, and in each stretch with no band */
  ledgerAfter: Ledger;
  /** the lowest or highest reading that met a discard rule on this or an earlier record of the lot */
  discardAfter: number | null;
  /** the longest stretch seen in each band on this or an earlier record of the lot */
  stretchAfter: Record<string, number>;
  /** how often the lot has left the range, and whether it came back */
  outAfter: OutState;
  numberLine: string;
}

export interface OutState {
  /** separate periods out of the range */
  times: number;
  /** when it first left the range */
  firstAt: number | null;
  /** the last record ended with it still out */
  open: boolean;
  /** it was seen in the range again after a period out */
  returned: boolean;
}
export const NEVER_OUT: OutState = { times: 0, firstAt: null, open: false, returned: false };

/** Adds one record to what is known about the lot's time out. A period that runs on from the last record counts once. */
function addOut(prior: OutState, a: Analysis, profile: Profile): OutState {
  const least = profile.handling?.outMinutes ?? 60;
  const carried = prior.open && !!a.startsAbove;
  const periods = a.excursions.filter((e) => e.peak > profile.labelRange.max && (e.hours * 60 >= least || (carried && e.start === a.start)));
  const fresh = periods.filter((e) => !(carried && e.start === a.start));
  const cameBack = periods.some((e) => e.end < a.end || !a.endsAbove) || (prior.open && !a.startsAbove);
  const last = periods[periods.length - 1];
  return {
    times: prior.times + fresh.length,
    firstAt: prior.firstAt ?? periods[0]?.start ?? null,
    open: !!a.endsAbove && !!last && last.end === a.end,
    returned: prior.returned || cameBack,
  };
}

/** The seven rules in order. Shown on the method page. */
export const VERDICT_RULES: { no: number; label: string; if: string; verdict: string }[] = [
  { no: 1, label: '1', if: 'The file cannot be read', verdict: 'Cannot judge' },
  { no: 2, label: '2', if: 'No profile, or no allowance, for the product', verdict: 'Hold' },
  { no: 3, label: '3', if: 'A discard rule is met', verdict: 'Reject' },
  { no: 4, label: '4', if: 'Time in a band that is not allowed', verdict: 'Hold' },
  { no: 5, label: '5', if: 'A gap with no readings longer than the profile allows (30 minutes when it names no number)', verdict: 'Hold' },
  { no: 6, label: '6a', if: "The lot's hours in one band are over that band's allowance", verdict: 'Hold' },
  { no: 6, label: '6b', if: "The lot's hours over all bands together are over the total the profile allows", verdict: 'Hold' },
  { no: 6, label: '6c', if: 'One stretch in a band lasted longer than the profile allows', verdict: 'Hold' },
  { no: 6, label: '6d', if: 'A rule of the profile about handling was broken: one time out only, not back in the range, or days from the first time out', verdict: 'Hold' },
  { no: 7, label: '7', if: 'None of the above', verdict: 'Release' },
];

/** The same rules counted as the page says: 7 rules, and rule 6 has 4 parts. */
export const RULE_LIST: { no: number; if: string; verdict: string; parts?: { label: string; if: string }[] }[] = [1, 2, 3, 4, 5, 6, 7].map((no) => {
  const rows = VERDICT_RULES.filter((r) => r.no === no);
  return rows.length === 1
    ? { no, if: rows[0].if, verdict: rows[0].verdict }
    : { no, if: 'A limit of the lot is broken, in one of 4 ways', verdict: rows[0].verdict, parts: rows.map((r) => ({ label: r.label, if: r.if })) };
});

/** What an allowance means, line by line, so a person reads it in plain words before accepting it. */
export function meaningOf(p: Profile): string[] {
  const out: string[] = [];
  let first = true;
  for (const b of p.bands) {
    const where = b.name.trim() || phrase(b.lo, b.hi);
    if (isNotAllowed(b)) {
      // rule 3 (a discard reading rejects) decides before rule 4 (a range not allowed holds), and the words follow that order
      const low = p.discard?.below;
      const high = p.discard?.above;
      if ((low !== undefined && b.hi !== null && b.hi <= low) || (high !== undefined && b.lo !== null && b.lo >= high)) continue;
      const rejects = [
        ...(low !== undefined && (b.lo === null || b.lo < low) ? [`below ${low} degrees`] : []),
        ...(high !== undefined && (b.hi === null || b.hi > high) ? [`above ${high} degrees`] : []),
      ];
      out.push(`Time ${where} is not allowed. Any is a Hold${rejects.length ? `, unless a reading is ${rejects.join(' or ')}, which rejects the record first` : ''}.`);
      continue;
    }
    out.push(`A lot${first ? ` of ${p.product}` : ''} may spend ${b.hours} hours in all${first ? ', over every shipment,' : ''} ${where}. After that it is a Hold.`);
    first = false;
  }
  if (p.totalHours !== undefined) out.push(`All bands together: at most ${p.totalHours} hours in all.`);
  for (const b of p.bands) if (b.maxStretchHours !== undefined && !isNotAllowed(b)) out.push(`One stretch in a band may last at most ${b.maxStretchHours} hours (${b.name.trim() || phrase(b.lo, b.hi)}).`);
  if (p.discard?.below !== undefined) out.push(`A reading below ${p.discard.below} degrees means discard: the record is Rejected.`);
  if (p.discard?.above !== undefined) out.push(`A reading above ${p.discard.above} degrees means discard: the record is Rejected.`);
  const h = p.handling;
  if (h?.oneTime) out.push('It may leave the range one time only.');
  if (h?.noReturn) out.push('Once out, it may not go back into the range.');
  if (h?.useWithinHours !== undefined) out.push(`It must be used within ${h.useWithinHours >= 48 ? `${Math.round(h.useWithinHours / 24)} days` : `${h.useWithinHours} hours`} of first leaving the range.`);
  // from how long a stretch out of the range counts as taken out, said so the number is never unstated
  if (h && (h.oneTime || h.noReturn || h.useWithinHours !== undefined)) {
    out.push(h.outMinutes === undefined
      ? 'A stretch out of the range counts as taken out only from 60 minutes (60 minutes, because this allowance names no other number).'
      : `A stretch out of the range counts as taken out only from ${h.outMinutes} minutes.`);
  }
  // the gap that holds a record: the product's own number, or 30 minutes when it names none, said so nobody finds an unstated limit
  out.push(p.maxNoDataMinutes === undefined
    ? 'A gap of more than 30 minutes with no readings holds the record (30 minutes, because this allowance names no other number).'
    : `A gap of more than ${p.maxNoDataMinutes} minutes with no readings holds the record.`);
  if (!p.acceptedBy) out.push('Until a quality person accepts it, no verdict uses this allowance: every verdict is a Hold.');
  return out;
}

/** Labels give weeks as days and the app counts in hours: an allowance of a week or more, in whole days, is said both ways. */
export function daysNote(p: Profile | null): string[] {
  return (p?.bands ?? [])
    .filter((b) => !isNotAllowed(b) && b.hours !== null && b.hours >= 168 && b.hours % 24 === 0)
    .map((b) => `Allowed ${b.name}: ${(b.hours as number) / 24} days (${b.hours} hours).`);
}

const ACTION: Record<VerdictWord, string> = { release: 'Release', hold: 'Hold for quality', reject: 'Reject', 'cannot-judge': '' };
const fmt = (n: number): string => String(Number(n.toFixed(2)));
const unitWord = (n: number, one: string, many: string) => (n === 1 ? one : many);

function duration(minutes: number): string {
  const m = Math.round(minutes * 100) / 100;
  if (m < 120) return `${fmt(m)} ${unitWord(m, 'minute', 'minutes')}`;
  const h = Math.round((m / 60) * 10) / 10;
  return `${fmt(h)} ${unitWord(h, 'hour', 'hours')}`;
}

function make(verdict: VerdictWord, ruleNo: number, words: string, rule: string, part = ''): Verdict {
  const headline = verdict === 'cannot-judge' ? words : `${words}. ${ACTION[verdict]}.`;
  return { verdict, ruleNo, ruleLabel: `${ruleNo}${part}`, words, rule, headline };
}

export function addLedger(a: Ledger, hours: Record<string, number>): Ledger {
  const out: Ledger = { ...a };
  for (const [k, v] of Object.entries(hours)) out[k] = (out[k] ?? 0) + v;
  return out;
}

/** The faults that stop a profile from giving Release. */
function profileFault(profile: Profile | null): string | null {
  if (!profile || profile.bands.length === 0) return 'No allowance on file for this product';
  if (!profile.source?.trim()) return 'The profile for this product has no source document';
  if (!profile.acceptedBy?.trim()) return 'The profile for this product is not accepted yet';
  if (profile.bands.some((b) => b.hours !== null && !(Number.isFinite(b.hours) && b.hours >= 0))) return 'A band of the profile for this product has no valid hours';
  return null;
}

function phraseOfKey(key: string): string {
  const [, lo, hi] = key.split(':');
  return phrase(lo === 'null' ? null : Number(lo), hi === 'null' ? null : Number(hi));
}

/** A record without its readings: what the rules need of it, worked out once under one allowance. */
export type Digest = { ok: true; analysis: Analysis; notes: string[] } | Extract<ReadResult, { ok: false }>;
export type Readable = ReadResult | Digest;

/** All hours outside the range, whatever the band. */
export const outsideHours = (ledger: Ledger): number => Object.values(ledger).reduce((a, h) => a + h, 0);

export function judge(input: { read: Readable; profile: Profile | null; ledgerBefore?: Ledger; priorDiscard?: number | null; priorStretch?: Record<string, number>; priorOut?: OutState }): Judgement {
  const { read, profile } = input;
  const before = input.ledgerBefore ?? {};
  const priorDiscard = input.priorDiscard ?? null;
  const priorStretch = input.priorStretch ?? {};
  const priorOut = input.priorOut ?? NEVER_OUT;

  if (!read.ok) {
    return { verdict: make('cannot-judge', 1, read.reason, 'The file cannot be read, so no verdict is given.'), ledgerAfter: { ...before }, discardAfter: priorDiscard, stretchAfter: priorStretch, outAfter: priorOut, numberLine: read.reason };
  }
  const analysis = 'analysis' in read ? read.analysis : analyse(read.readings, profile);
  const ledgerAfter = addLedger(before, { ...analysis.hoursByBand, ...analysis.uncoveredByKey });
  const discardAfter = analysis.discardHit ? analysis.discardHit.value : priorDiscard;
  const stretchAfter: Record<string, number> = { ...priorStretch };
  for (const [k, hours] of Object.entries(analysis.longestByBand ?? {})) stretchAfter[k] = Math.max(stretchAfter[k] ?? 0, hours);
  const outAfter = profile ? addOut(priorOut, analysis, profile) : priorOut;
  const done = (v: Verdict, l = ledgerAfter): Judgement => {
    const n = analysis.excursions.length;
    const numberLine = n > 0 ? `${n} ${n === 1 ? 'excursion' : 'excursions'}. ${v.headline}` : v.headline;
    return { verdict: v, analysis, ledgerAfter: l, discardAfter, stretchAfter, outAfter, numberLine };
  };

  // rule 2
  const fault = profileFault(profile);
  if (fault || !profile) {
    const rule = fault === 'No allowance on file for this product'
      ? 'There is no allowance for this product, so the app does not release it.'
      : 'A profile is not used until it holds its source, its hours and the acceptance of a quality person.';
    return done(make('hold', 2, fault ?? 'No allowance on file for this product', rule), { ...before });
  }
  // rule 3: this record, or an earlier record of the same lot
  if (analysis.discardHit) {
    return done(make('reject', 3, `A reading of ${fmt(analysis.discardHit.value)} degrees. The profile says discard`, 'The profile says to discard a product that reaches this reading.'));
  }
  if (priorDiscard !== null) {
    return done(make('reject', 3, `An earlier record of this lot reached ${fmt(priorDiscard)} degrees. The profile says discard`, 'The profile says to discard a product that reaches this reading, and it is the same lot.'));
  }
  // rule 4: time in a band that is not allowed, or where the profile has no band, over the whole lot
  const bad: string[] = [];
  for (const b of profile.bands) {
    const hours = ledgerAfter[b.id] ?? 0;
    if (isNotAllowed(b) && hours > 0) bad.push(`${duration(hours * 60)} ${phrase(b.lo, b.hi)}, which this product does not allow`);
  }
  for (const [k, hours] of Object.entries(ledgerAfter)) {
    if (k.startsWith('uncovered:') && hours > 0) bad.push(`${duration(hours * 60)} ${phraseOfKey(k)}, where the profile has no allowance`);
  }
  if (bad.length) {
    return done(make('hold', 4, bad.join('. '), 'The profile does not allow this time at this temperature.'));
  }
  // rule 5
  const limit = profile.maxNoDataMinutes ?? 30;
  if (analysis.noData.minutes > limit) {
    return done(make('hold', 5, `${duration(analysis.noData.minutes)} with no readings`, `More than ${limit} minutes with no readings, so the record is not complete enough to release.`));
  }
  // rule 6
  const withHours = profile.bands.filter((b) => !isNotAllowed(b));
  const over = withHours.filter((b) => (ledgerAfter[b.id] ?? 0) > (b.hours as number));
  if (over.length) {
    const b = over[0];
    // one band keeps its short words; with several, every one that is over is named, so a person fixes all of them
    if (over.length > 1) {
      return done(make('hold', 6, over.map((x) => `${fmt(ledgerAfter[x.id])} of ${x.hours} allowed hours used in the band ${x.name}`).join('. '), `The lot's total is over its allowance in ${over.length} bands.`, 'a'));
    }
    return done(make('hold', 6, `${fmt(ledgerAfter[b.id])} of ${b.hours} allowed hours used`, `The lot's total in the band ${b.name} is over its allowance.`, 'a'));
  }
  const total = outsideHours(ledgerAfter);
  const cap = profile.totalHours;
  if (cap !== undefined && total > cap) {
    return done(make('hold', 6, `${fmt(total)} of ${cap} allowed hours outside the range used`, "The lot's total over all bands together is over its allowance.", 'b'));
  }
  const long = withHours.find((b) => b.maxStretchHours !== undefined && (stretchAfter[b.id] ?? 0) > b.maxStretchHours);
  if (long) {
    return done(make('hold', 6, `One stretch of ${duration(stretchAfter[long.id] * 60)} ${phrase(long.lo, long.hi)}, longer than the ${long.maxStretchHours} allowed`, `The profile limits how long one stretch in the band ${long.name} may last.`, 'c'));
  }
  const handling = profile.handling;
  const HANDLING = 'The profile limits how the lot may be handled out of the range.';
  if (handling?.noReturn && outAfter.returned) {
    return done(make('hold', 6, 'Back in the range after time out of it. The profile says not to put it back', HANDLING, 'd'));
  }
  if (handling?.oneTime && outAfter.times > 1) {
    return done(make('hold', 6, `Taken out of the range ${outAfter.times} times. The profile allows one time`, HANDLING, 'd'));
  }
  if (handling?.useWithinHours !== undefined && outAfter.firstAt !== null) {
    const since = (analysis.end - outAfter.firstAt) / 3_600_000;
    if (since > handling.useWithinHours) {
      const span = (h: number) => (h >= 48 ? `${Math.round(h / 24)} days` : `${fmt(Math.round(h * 10) / 10)} hours`);
      const allowed = handling.useWithinHours >= 48 && since >= 48 ? String(Math.round(handling.useWithinHours / 24)) : span(handling.useWithinHours);
      return done(make('hold', 6, `${span(since)} since it first left the range. The profile allows ${allowed}`, HANDLING, 'd'));
    }
  }
  // rule 7
  const used = withHours.filter((b) => (ledgerAfter[b.id] ?? 0) > 0);
  let words: string;
  if (withHours.length === 0) words = 'No time outside the range';
  else {
    const tight = (used.length ? used : withHours).reduce((best, b) => {
      const r = (ledgerAfter[b.id] ?? 0) / (b.hours as number);
      const rb = (ledgerAfter[best.id] ?? 0) / (best.hours as number);
      return r > rb ? b : best;
    });
    const u = ledgerAfter[tight.id] ?? 0;
    const left = (tight.hours as number) - u;
    const core = `${fmt(u)} of ${tight.hours} allowed hours used. ${fmt(left)} ${unitWord(Number(fmt(left)), 'hour', 'hours')} left`;
    words = used.length ? core : `No time outside the range. ${core}`;
    // the budget over all bands is named when it is the tighter one
    if (cap !== undefined && used.length && total / cap > u / (tight.hours as number)) {
      words = `${fmt(total)} of ${cap} allowed hours outside the range used. ${fmt(cap - total)} ${unitWord(Number(fmt(cap - total)), 'hour', 'hours')} left`;
    }
  }
  return done(make('release', 7, words, 'No rule above applies.'));
}

export interface LotTicket {
  id: string;
  fingerprint: string;
  read: Readable;
}

export interface LotTicketResult extends Judgement {
  id: string;
  fingerprint: string;
  start: number | null;
  duplicateOf?: string;
}

export interface LotResult { tickets: LotTicketResult[]; ledger: Ledger; discard: number | null; stretch?: Record<string, number>; out?: OutState }

/** The fingerprint of a logger file: the same text always gives the same one. */
export async function fingerprintText(text: string): Promise<string> {
  return sha256Hex(new TextEncoder().encode(text));
}

/**
 * Judges every ticket of a lot in the order of their readings. Time outside the range is added over all tickets, and
 * so are time in a band that is not allowed and a discard reading: a lot that reached one cannot be released on a
 * later ticket. The same file on two tickets counts once.
 */
export function judgeLot(profile: Profile | null, tickets: LotTicket[]): LotResult {
  const startOf = (r: Readable) => (!r.ok ? null : 'analysis' in r ? r.analysis.start : r.readings[0].t);
  const withStart = tickets.map((t, i) => ({ t, i, start: startOf(t.read) }));
  withStart.sort((a, b) => {
    if (a.start === null && b.start === null) return a.i - b.i;
    if (a.start === null) return 1;
    if (b.start === null) return -1;
    return a.start - b.start || a.i - b.i;
  });
  let ledger: Ledger = {};
  let discard: number | null = null;
  let stretch: Record<string, number> = {};
  let away: OutState = NEVER_OUT;
  const seen = new Map<string, LotTicketResult>();
  const out: LotTicketResult[] = [];
  for (const { t, start } of withStart) {
    const first = seen.get(t.fingerprint);
    if (first && t.read.ok) {
      out.push({ ...first, id: t.id, duplicateOf: first.id });
      continue;
    }
    const j = judge({ read: t.read, profile, ledgerBefore: ledger, priorDiscard: discard, priorStretch: stretch, priorOut: away });
    ledger = j.ledgerAfter;
    discard = j.discardAfter;
    stretch = j.stretchAfter;
    away = j.outAfter;
    const res: LotTicketResult = { ...j, id: t.id, fingerprint: t.fingerprint, start };
    if (t.read.ok) seen.set(t.fingerprint, res);
    out.push(res);
  }
  return { tickets: out, ledger, discard, stretch, out: away };
}

const HOURS_RULE = 'Hours count the time between a reading in the range and one outside it as outside';

/**
 * The note under a lot's allowance: the rule, with this lot's own two ways of counting (the hours the rule gives, and the
 * readings outside the range times the time between readings) when every record that was read carries them.
 */
export function lotHoursNote(lot: Pick<LotResult, 'tickets'>): string {
  const read = lot.tickets.filter((t) => !t.duplicateOf && t.verdict.verdict !== 'cannot-judge').map((t) => t.analysis);
  const rows = read.every((a) => a?.rowsOutside !== undefined) ? read.reduce((n, a) => n + a!.rowsOutside!, 0) : 0;
  if (!rows) return `${HOURS_RULE}, so they can stand a little above the number of rows times the interval.`;
  const hours = read.reduce((n, a) => n + a!.excursions.reduce((h, e) => h + e.hours, 0), 0);
  const byRows = read.reduce((n, a) => n + (a!.rowsOutside! * a!.stepMs) / 3_600_000, 0);
  const inHours = (n: number) => `${fmt(n)} ${unitWord(Number(fmt(n)), 'hour', 'hours')}`;
  return `${HOURS_RULE}. On this lot that makes ${inHours(hours)}, against ${inHours(byRows)} from its ${rows} ${unitWord(rows, 'reading', 'readings')} outside the range times the time between readings.`;
}

export interface LotStanding { verdict: VerdictWord; /** the first line of the lot's screen */ line: string; headline: string; excursions: number; unread: number }

/**
 * Where a whole lot stands. The excursions of every record are counted, the strictest verdict among the records that
 * could be read wins, and a record that cannot be read is counted beside it, never in front of it. A hold that a
 * person released no longer holds the lot.
 */
export function lotStanding(lot: Pick<LotResult, 'tickets'>, released: ReadonlySet<string> = new Set()): LotStanding {
  const read = lot.tickets.filter((t) => t.verdict.verdict !== 'cannot-judge');
  const unread = lot.tickets.length - read.length;
  const excursions = read.reduce((a, t) => a + (t.duplicateOf ? 0 : t.analysis?.excursions.length ?? 0), 0);
  const open = read.filter((t) => !released.has(t.id));
  const worst = ['reject', 'hold', 'release'].map((w) => open.filter((t) => t.verdict.verdict === w)).find((x) => x.length) ?? read;
  const pick = worst[worst.length - 1] ?? lot.tickets[lot.tickets.length - 1];
  const headline = pick?.verdict.headline ?? '';
  const line = excursions > 0 ? `${excursions} ${excursions === 1 ? 'excursion' : 'excursions'}. ${headline}` : headline;
  return { verdict: pick?.verdict.verdict ?? 'cannot-judge', line, headline, excursions, unread };
}
