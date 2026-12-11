import { handlingWords, type Handling } from './types';
import { refusal, toolResult } from '@cg/kit';
import { isNotAllowed } from './analysis';
import { checkColumnMapping, checkNote, checkProfileProposal } from './checks';
import { layoutOf, peekTable, readLogger, type Layout, type ReadResult } from './reader';
import type { Band, Kind, Profile } from './types';
import { analyse } from './analysis';
import { utc } from './handover';
import { judge, judgeLot, lotStanding, outsideHours, type Digest, type LotResult, type LotTicketResult, type Readable } from './verdict';

export interface CvTicket { id: string; summary: string; lot: string; fileName: string; fingerprint: string; product?: string }

/** What a person decided about a held lot. The code's verdict stays as it was. */
export interface CvDecision { ticket: string; status: 'waiting' | 'released' | 'rejected'; decidedBy?: string; reason?: string; decidedOn?: string; /** the moment of the decision, in UTC */ decidedAt?: string; workItem?: string; judged?: Snapshot }

/** What the code said at the moment a person decided. A later change of the allowance does not rewrite it. */
export interface Snapshot { verdict: string; ruleNo: number; ruleLabel?: string; rule: string; headline: string; numberLine: string; product?: string; version?: number }

export const snapshotOf = (result: LotTicketResult, profile: Profile | null): Snapshot => ({
  verdict: result.verdict.verdict, ruleNo: result.verdict.ruleNo, ruleLabel: result.verdict.ruleLabel, rule: result.verdict.rule, headline: result.verdict.headline, numberLine: result.numberLine,
  ...(profile ? { product: profile.product, version: profile.version } : {}),
});

/** The upper end of a band as a person types it. "Below 0" stays below 0; a new "up to" includes its number. */
export const editBandHi = (b: Band, hi: number | null): Band => ({ ...b, hi, hiIncl: hi === null ? false : b.hi === null ? b.lo !== null : b.hiIncl });

/** Which numbers a band holds, from its shape alone, so the order of typing does not matter. */
export function normalizeBand(b: Band, range: { min: number; max: number }): Band {
  if (b.lo === null || b.hi === null) return { ...b, loIncl: false, hiIncl: false };
  if (b.lo >= range.max) return { ...b, loIncl: false, hiIncl: true };
  if (b.hi <= range.min) return { ...b, loIncl: true, hiIncl: false };
  return b;
}

export function newBandId(bands: { id: string }[]): string {
  const taken = new Set(bands.map((b) => b.id));
  let n = 1;
  while (taken.has(`b${n}`)) n++;
  return `b${n}`;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/**
 * The records after a product is saved. A renamed product keeps its records. When a second product comes, the records
 * that named none stay with the first. `products` are the names before the save, `previous` the name before a rename.
 */
export function retagTickets<T extends { product?: string }>(tickets: T[], products: string[], name: string, previous?: string): T[] {
  const at = products.findIndex((p) => sameName(p, previous ?? name));
  const was = at >= 0 ? products[at] : null;
  if (was && !sameName(was, name)) return tickets.map((t) => (t.product && sameName(t.product, was) ? { ...t, product: name } : t));
  if (at < 0 && products.length === 1) return tickets.map((t) => (t.product ? t : { ...t, product: products[0] }));
  return tickets;
}

/** Why a person's decision is refused, or null. Only a held record is decided, and a rejected lot is never released. */
export function mayDecide(d: CvData, ticket: string, decision: string): string | null {
  const j = judgeData(d);
  const found = j.find(ticket);
  if (!found) return 'No such record.';
  if (found.result.verdict.verdict !== 'hold') return `${found.ticket.id} is not held, so there is nothing to decide.`;
  const r = j.rejected[j.keyOf(found.ticket)];
  if (decision === 'release' && r) return `Lot ${found.ticket.lot} was rejected on ${r.ticket} by ${r.by}. It cannot be released.`;
  return null;
}

/** The column names and first rows of a ticket's file, so the agent can say which column is which. */
export async function peekFile(store: CvStore, input: { ticket: string }): Promise<string> {
  const d = await store.data();
  if (!d) return NO_DATA + '.';
  const t = d.tickets.find((x) => x.id.toLowerCase() === String(input.ticket ?? '').trim().toLowerCase());
  if (!t) return noTicket(input.ticket) + '.';
  const text = d.files[t.id] ?? (await store.fileOf?.(t.id));
  if (!text) return 'This file is not kept here.';
  const peek = peekTable(text);
  const rows = text.split(/\r?\n/).slice(peek.headerRow + 1, peek.headerRow + 6).map((r) => r.slice(0, 200));
  return toolResult({ ticket: t.id, columns: peek.columns.map((name, i) => ({ number: i + 1, name })), rows }, SOURCE);
}

export interface CvData {
  /** the only allowance, kept for a site with one product */
  profile: Profile | null;
  /** one allowance for each product */
  profiles?: Profile[];
  holds?: CvDecision[];
  tickets: CvTicket[];
  files: Record<string, string>;
  /** records whose file is not at hand: their short form */
  digests?: Record<string, Digest>;
  layouts: Record<string, Layout>;
  quality: string[];
}

/** An agent proposes, a person accepts: a proposal changes nothing until it is accepted. */
export interface CvProposal {
  id: string;
  kind: 'columns' | 'profile';
  target: string;
  summary: string;
  value: unknown;
  by: string;
  at: string;
}

export interface CvStore {
  data(): Promise<CvData | null>;
  notesOf(): Promise<Record<string, string>>;
  saveNote(ticket: string, text: string): Promise<void>;
  proposals(): Promise<CvProposal[]>;
  saveProposals(p: CvProposal[]): Promise<void>;
  /** the text of one stored file, when the data was read without files */
  fileOf?(ticket: string): Promise<string | undefined>;
  /** keep a note the check turned down, with the answer it got */
  saveRefusal?(ticket: string, r: { text: string; answer: string }): Promise<void>;
}

const NO_DATA = 'There is nothing loaded yet. Load a lot or judge a file in the app first';
const SOURCE = [{ label: 'Cold Verdict record' }];

/** The logger model of a file: its column names. The confirmed columns are saved per model. */
export const modelKey = (text: string): string => peekTable(text).columns.join('|').toLowerCase();

export function readTicket(d: CvData, id: string): Readable {
  const text = d.files[id];
  if (!text && d.digests?.[id]) return d.digests[id];
  if (!text) return { ok: false, code: 'empty', reason: 'Cannot judge: this file was too large to keep here. Drop it again to judge it.', found: '' };
  return readLogger(text, { layout: d.layouts[modelKey(text)] });
}

/** What is kept of a record so that screens and tools need not read its whole file again. */
export function digestOf(d: CvData, t: { id: string; product?: string }): Digest {
  const read = readTicket(d, t.id);
  if (!read.ok) return read;
  return 'analysis' in read ? read : { ok: true, analysis: analyse(read.readings, profileFor(d, t)), notes: read.notes };
}

/** The allowance a ticket is judged by: its own product's. With no product named, the only one there is. */
export function profileFor(d: Pick<CvData, 'profile' | 'profiles'>, t: { product?: string }): Profile | null {
  const list = d.profiles ?? (d.profile ? [d.profile] : []);
  const name = t.product?.trim().toLowerCase();
  if (name) return list.find((p) => p.product.toLowerCase() === name) ?? null;
  return list.length === 1 ? list[0] : null;
}

export interface Judged {
  lots: Record<string, LotResult>;
  /** the allowance each lot was judged by */
  allowance: Record<string, Profile | null>;
  /** lots a person rejected, with the record they decided on */
  rejected: Record<string, { ticket: string; by: string }>;
  keyOf(t: CvTicket): string;
  find(id: string): { ticket: CvTicket; result: LotTicketResult } | undefined;
}

/** Judges every lot of the data. A lot number used by two products is two lots. A ticket is found by its id. */
export function judgeData(d: CvData): Judged {
  const lotOf = (t: CvTicket) => t.lot || '(no lot number)';
  const productOf = (t: CvTicket) => profileFor(d, t)?.product ?? t.product ?? 'no product';
  const products = new Map<string, Set<string>>();
  for (const t of d.tickets) products.set(lotOf(t), (products.get(lotOf(t)) ?? new Set()).add(productOf(t)));
  const keyOf = (t: CvTicket) => (products.get(lotOf(t))!.size > 1 ? `${lotOf(t)} (${productOf(t)})` : lotOf(t));
  const lots: Record<string, LotResult> = {};
  const allowance: Record<string, Profile | null> = {};
  for (const key of new Set(d.tickets.map(keyOf))) {
    const mine = d.tickets.filter((t) => keyOf(t) === key);
    allowance[key] = profileFor(d, mine[0]);
    lots[key] = judgeLot(allowance[key], mine.map((t) => ({ id: t.id, fingerprint: t.fingerprint, read: readTicket(d, t.id) })));
  }
  // a person's "reject" follows the lot: every other record of it says so
  const rejected: Record<string, { ticket: string; by: string }> = {};
  for (const h of d.holds ?? []) {
    if (h.status !== 'rejected') continue;
    const t = d.tickets.find((x) => x.id === h.ticket);
    if (t) rejected[keyOf(t)] = { ticket: t.id, by: h.decidedBy ?? '' };
  }
  return {
    lots, allowance, keyOf, rejected,
    find(id) {
      const ticket = d.tickets.find((t) => t.id.toLowerCase() === id.trim().toLowerCase());
      if (!ticket) return undefined;
      const result = lots[keyOf(ticket)].tickets.find((r) => r.id === ticket.id);
      return result ? { ticket, result } : undefined;
    },
  };
}

/** The decision of a person on a ticket, as a tool or the agent reports it. */
export function decisionOf(d: Pick<CvData, 'holds'>, ticket: string): { decision: string; by: string; reason: string; on: string | null } | null {
  const h = d.holds?.find((x) => x.ticket === ticket && x.status !== 'waiting');
  return h ? { decision: h.status, by: h.decidedBy ?? '', reason: h.reason ?? '', on: h.decidedOn ?? null } : null;
}

const noTicket = (ref: string) => `No record named "${ref}"`;

export async function saveNote(store: CvStore, input: { ticket: string; text: string }): Promise<string> {
  const d = await store.data();
  if (!d) return refusal([NO_DATA]);
  const found = judgeData(d).find(String(input.ticket ?? ''));
  if (!found) return refusal([noTicket(input.ticket)]);
  const text = String(input.text ?? '').trim();
  if (!text) return refusal(['The note has no text']);
  const j = judgeData(d);
  const r = checkNote(text, found.result, profileFor(d, found.ticket), { lot: found.ticket.lot, ticket: found.ticket.id, decision: d.holds?.find((h) => h.ticket === found.ticket.id && h.status !== 'waiting')?.status, lotRejected: j.rejected[j.keyOf(found.ticket)] });
  if (!r.ok) {
    const answer = refusal(r.reasons);
    await store.saveRefusal?.(found.ticket.id, { text, answer });
    return answer;
  }
  await store.saveNote(found.ticket.id, text);
  return `Saved. The note is saved on ${found.ticket.id}.`;
}

export async function proposeColumns(
  store: CvStore,
  input: { ticket: string; date: number; time: number; temperature: number; unit: string; dayFirst?: string | boolean },
  by: string,
  now = '1970-01-01',
): Promise<string> {
  const d = await store.data();
  if (!d) return refusal([NO_DATA]);
  const t = d.tickets.find((x) => x.id.toLowerCase() === String(input.ticket ?? '').trim().toLowerCase());
  if (!t) return refusal([noTicket(input.ticket)]);
  const text = d.files[t.id] ?? (await store.fileOf?.(t.id));
  if (!text) return refusal(['This file is not kept here, so its columns cannot be checked']);
  const unit = String(input.unit ?? '').toUpperCase();
  if (unit !== 'C' && unit !== 'F') return refusal(['The unit must be Celsius or Fahrenheit: C or F']);
  const cols = peekTable(text).columns.length;
  const num = (n: number) => Math.trunc(Number(n));
  for (const [label, n, min] of [['date', input.date, 1], ['temperature', input.temperature, 1], ['time', input.time, 0]] as const) {
    if (!(num(n) >= min && num(n) <= cols)) return refusal([`The ${label} column ${n} is not a column of this file, which has ${cols}`]);
  }
  const mapping = { date: num(input.date) - 1, time: num(input.time) === 0 ? null : num(input.time) - 1, temperature: num(input.temperature) - 1 };
  const said = String(input.dayFirst ?? '').trim().toLowerCase();
  const dayFirst = ['true', 'yes', 'day'].includes(said) ? true : ['false', 'no', 'month'].includes(said) ? false : undefined;
  const bad = checkColumnMapping(text, mapping, unit as 'C' | 'F', dayFirst);
  if (bad) return refusal([bad.replace(/\.$/, '')]);
  const good = readLogger(text, { mapping, unit: unit as 'C' | 'F', dayFirst });
  if (!good.ok) return refusal([good.reason]);
  const list = await store.proposals();
  await store.saveProposals([
    ...list.filter((p) => !(p.kind === 'columns' && p.target === t.id)),
    { id: `p-${t.id}-columns`, kind: 'columns', target: t.id, summary: `Date column ${input.date}, time column ${input.time || 'none'}, temperature column ${input.temperature}, ${unit === 'C' ? 'Celsius' : 'Fahrenheit'}${good.dayFirst === undefined ? '' : `, ${good.dayFirst ? 'day' : 'month'} first`}`, value: { key: modelKey(text), layout: layoutOf(good) }, by, at: now },
  ]);
  return `Proposed. A person confirms the columns of ${t.id} on the record screen.`;
}

const fix = (n: number) => Number(n.toFixed(2));

/** The lot keys that a lot number means: one, or one per product when two products use the number. */
function lotKeys(j: Judged, d: CvData, lot: string, product?: string): string[] {
  const want = lot.trim().toLowerCase();
  const exact = Object.keys(j.lots).filter((k) => k.toLowerCase() === want);
  const keys = exact.length ? exact : [...new Set(d.tickets.filter((t) => t.lot.toLowerCase() === want).map((t) => j.keyOf(t)))];
  const p = product?.trim().toLowerCase();
  return p ? keys.filter((k) => j.allowance[k]?.product.toLowerCase() === p) : keys;
}

export async function getLotLedger(store: CvStore, input: { lot: string; product?: string }): Promise<string> {
  const d = await store.data();
  if (!d) return NO_DATA + '.';
  const j = judgeData(d);
  const keys = lotKeys(j, d, String(input.lot ?? ''), input.product);
  if (!keys.length) return `No records for lot ${input.lot}.`;
  if (keys.length > 1) return `Lot ${input.lot} is used by ${keys.length} products. Name one: ${keys.map((k) => j.allowance[k]?.product ?? k).join(', ')}.`;
  const lot = keys[0];
  const res = j.lots[lot];
  const profile = j.allowance[lot];
  const released = new Set((d.holds ?? []).filter((h) => h.status === 'released').map((h) => h.ticket));
  const standing = lotStanding(res, released);
  const usable = !!profile?.acceptedBy?.trim() && !!profile?.source?.trim();
  const bands = (usable ? profile?.bands ?? [] : []).filter((b) => !isNotAllowed(b)).map((b) => ({ band: b.name, used: fix(res.ledger[b.id] ?? 0), allowed: b.hours as number, left: fix((b.hours as number) - (res.ledger[b.id] ?? 0)) }));
  return toolResult({
    lot, verdict: standing.verdict, headline: standing.headline, excursions: standing.excursions, recordsThatCannotBeRead: standing.unread, bands,
    tickets: res.tickets.map((t) => ({ id: t.id, verdict: t.verdict.verdict, headline: t.verdict.headline, decidedByAPerson: decisionOf(d, t.id) })),
    allowance: profile ? (usable ? { product: profile.product, source: profile.source, version: profile.version } : { accepted: false }) : null,
    lotRejected: j.rejected[lot] ?? null,
  }, SOURCE);
}

/** Every lot with where it stands, so an agent need not be told a number first. */
export async function listLots(store: CvStore): Promise<string> {
  const d = await store.data();
  if (!d) return NO_DATA + '.';
  const j = judgeData(d);
  const released = new Set((d.holds ?? []).filter((h) => h.status === 'released').map((h) => h.ticket));
  return toolResult({ lots: Object.entries(j.lots).map(([lot, r]) => ({ lot, product: j.allowance[lot]?.product ?? null, records: r.tickets.length, verdict: lotStanding(r, released).verdict, rejected: !!j.rejected[lot] })) }, SOURCE);
}

/** The holds that still wait for a person. */
export async function listHolds(store: CvStore): Promise<string> {
  const d = await store.data();
  if (!d) return NO_DATA + '.';
  const j = judgeData(d);
  const done = new Set((d.holds ?? []).filter((h) => h.status !== 'waiting').map((h) => h.ticket));
  const waiting = d.tickets.map((t) => j.find(t.id)).filter((f) => f && f.result.verdict.verdict === 'hold' && !f.result.duplicateOf && !done.has(f.ticket.id));
  return toolResult({ waiting: waiting.map((f) => ({ ticket: f!.ticket.id, lot: f!.ticket.lot, headline: f!.result.verdict.headline, workItem: d.holds?.find((h) => h.ticket === f!.ticket.id)?.workItem ?? null })) }, SOURCE);
}

export interface LookAhead { verdict: string; rule: string; headline: string; left: { band: string; hoursLeft: number }[] }

/** What the rules would say if the lot spent these hours more at this temperature. Nothing is written. */
export function lookAhead(lot: Pick<LotResult, 'ledger' | 'discard' | 'stretch' | 'out'> & { tickets?: LotResult['tickets'] }, profile: Profile | null, hours: number, temp: number): LookAhead | null {
  if (!(hours > 0 && hours <= 2000 && Number.isFinite(temp))) return null;
  const steps = Math.max(1, Math.round(hours * 2));
  // the hours asked about follow the lot's last reading, so days counted from a first time out stay true
  const last = Math.max(0, ...(lot.tickets ?? []).map((t) => t.analysis?.end ?? 0));
  const from = last || Date.UTC(2100, 0, 1);
  const readings = Array.from({ length: steps + 1 }, (_, i) => ({ t: from + (i * hours * 3_600_000) / steps, temp }));
  const after = judge({ read: { ok: true, readings, unit: 'C', mapping: { date: 0, time: null, temperature: 1 }, delimiter: ',', headerRow: 0, columns: [], notes: [], skipped: 0 }, profile, ledgerBefore: lot.ledger, priorDiscard: lot.discard, priorStretch: lot.stretch, priorOut: lot.out });
  return {
    verdict: after.verdict.verdict, rule: after.verdict.rule, headline: after.verdict.headline,
    left: [
      ...(profile?.bands ?? []).filter((b) => b.hours !== null).map((b) => ({ band: b.name, hoursLeft: fix((b.hours as number) - (after.ledgerAfter[b.id] ?? 0)) })),
      ...(profile?.totalHours !== undefined ? [{ band: 'all bands together', hoursLeft: fix(profile.totalHours - outsideHours(after.ledgerAfter)) }] : []),
    ],
  };
}

/** The look ahead as a tool answers it. */
export async function simulate(store: CvStore, input: { lot: string; hours: number; temperature: number; product?: string }): Promise<string> {
  const d = await store.data();
  if (!d) return NO_DATA + '.';
  const j = judgeData(d);
  const keys = lotKeys(j, d, String(input.lot ?? ''), input.product);
  if (keys.length !== 1) return keys.length ? `Name the product: ${keys.map((k) => j.allowance[k]?.product ?? k).join(', ')}.` : `No records for lot ${input.lot}.`;
  const hours = Number(input.hours);
  const temp = Number(input.temperature);
  const after = lookAhead(j.lots[keys[0]], j.allowance[keys[0]], hours, temp);
  if (!after) return 'Give the hours, from 0 to 2000, and the temperature in degrees Celsius.';
  return toolResult({ lot: keys[0], ifHours: hours, atDegrees: temp, ...after, lotRejected: j.rejected[keys[0]] ?? null, note: 'A look ahead. Nothing was recorded.' }, SOURCE);
}

export async function judgeRecord(store: CvStore, input: { ticket: string }): Promise<string> {
  const d = await store.data();
  if (!d) return NO_DATA + '.';
  const found = judgeData(d).find(String(input.ticket ?? ''));
  if (!found) return noTicket(input.ticket) + '.';
  const v = found.result.verdict;
  return toolResult({
    ticket: found.ticket.id, lot: found.ticket.lot, verdict: v.verdict, ruleLabel: v.ruleLabel, words: v.words, rule: v.rule,
    headline: v.headline, numberLine: found.result.numberLine, excursions: found.result.analysis?.excursions.length ?? 0,
    allowanceVersion: profileFor(d, found.ticket)?.version ?? null,
    decidedByAPerson: decisionOf(d, found.ticket.id),
    lotRejected: judgeData(d).rejected[judgeData(d).keyOf(found.ticket)] ?? null,
  }, SOURCE);
}

export async function excursionsOf(store: CvStore, input: { ticket: string }): Promise<string> {
  const d = await store.data();
  if (!d) return NO_DATA + '.';
  const found = judgeData(d).find(String(input.ticket ?? ''));
  if (!found) return noTicket(input.ticket) + '.';
  const a = found.result.analysis;
  return toolResult({
    ticket: found.ticket.id,
    excursions: (a?.excursions ?? []).map((e) => ({ start: new Date(e.start).toISOString().slice(0, 16), end: new Date(e.end).toISOString().slice(0, 16), hours: fix(e.hours), peak: fix(e.peak) })),
    noDataMinutes: a ? Math.round(a.noData.minutes) : null,
  }, SOURCE);
}

export async function productProfile(store: CvStore, input: { product: string }): Promise<string> {
  const d = await store.data();
  if (!d) return NO_DATA + '.';
  const p = profileFor(d, { product: String(input.product ?? '') || 'none' });
  if (!p) return toolResult({ found: false, product: input.product }, SOURCE);
  return toolResult({
    found: true, product: p.product, kind: p.kind, labelRange: p.labelRange, source: p.source, version: p.version, acceptedBy: p.acceptedBy ?? null, totalHours: p.totalHours ?? null, handling: p.handling ?? null,
    bands: p.bands.map((b) => ({ name: b.name, hours: b.hours, notAllowed: isNotAllowed(b) })),
  }, SOURCE);
}

export interface BandInput { name: string; lo: number | null; hi: number | null; loIncl: boolean; hiIncl: boolean; hours: number | null; notAllowed: boolean }

const HOT = /^\s*(?:above|over)\s+(-?\d+(?:\.\d+)?)(?:\s+(?:and\s+)?(?:up to|to)\s+(-?\d+(?:\.\d+)?))?\s*(?:degrees|°c|c)?\s*:\s*(.*)$/i;
const COLD = /^\s*(?:below|under)\s+(-?\d+(?:\.\d+)?)(?:\s+(?:and\s+)?down to\s+(-?\d+(?:\.\d+)?))?\s*(?:degrees|°c|c)?\s*:\s*(.*)$/i;

/** Reads the lines of a pasted stability letter, such as "above 8 up to 15 degrees: 72 hours". */
export function parseBands(text: string): { bands: BandInput[]; problems: string[] } {
  const bands: BandInput[] = [];
  const problems: string[] = [];
  for (const line of text.split(/\r?\n|;/).map((l) => l.trim()).filter(Boolean)) {
    const hot = HOT.exec(line);
    const cold = hot ? null : COLD.exec(line);
    const m = hot ?? cold;
    if (!m) { problems.push(`The line "${line}" could not be read`); continue; }
    const rest = m[3];
    const notAllowed = /not allowed/i.test(rest);
    const all = [...rest.matchAll(/(-?\d+(?:\.\d+)?)\s*(?:hours?|h)\b/gi)];
    if (all.length > 1) { problems.push(`The line "${line}" holds more than one number of hours`); continue; }
    const hours = notAllowed ? null : all[0] ? Number(all[0][1]) : null;
    if (hot) {
      const lo = Number(m[1]);
      const hi = m[2] !== undefined ? Number(m[2]) : null;
      bands.push({ name: hi === null ? `above ${lo} degrees` : `above ${lo} and up to ${hi} degrees`, lo, hi, loIncl: false, hiIncl: hi !== null, hours, notAllowed });
    } else {
      const hi = Number(m[1]);
      const lo = m[2] !== undefined ? Number(m[2]) : null;
      bands.push({ name: lo === null ? `below ${hi} degrees` : `below ${hi} and down to ${lo} degrees`, lo, hi, loIncl: lo !== null, hiIncl: false, hours, notAllowed });
    }
  }
  return { bands, problems };
}

/** The handling rules as the agent writes them, parts parted by ; or , . A part the app cannot hold is named, never dropped. */
export function parseHandling(text: string): { handling: Handling; problems: string[] } {
  const handling: Handling = {};
  const problems: string[] = [];
  for (const part of text.split(/[;,\n]/).map((x) => x.trim()).filter(Boolean)) {
    const days = /(?:use|discard)\w*\s+(?:it\s+)?(?:within|after)\s+(\d+(?:\.\d+)?)\s*days?/i.exec(part);
    if (days && Number(days[1]) > 0) handling.useWithinHours = Number(days[1]) * 24;
    else if (/^(?:one time|once|single period)(?:\s+only)?$/i.test(part)) handling.oneTime = true;
    else if (/\bnot\s+(?:to\s+)?(?:be\s+)?(?:return(?:ed)?|put back|placed back|back)\b/i.test(part)) handling.noReturn = true;
    else problems.push(`The handling rule "${part}" is not one the app can hold`);
  }
  return { handling, problems };
}

export async function proposeProfile(
  store: CvStore,
  input: { product: string; kind: string; rangeMin: number; rangeMax: number; source: string; bands: string; discardBelow?: number; discardAbove?: number; totalHours?: number; handling?: string },
  by: string,
  now = '1970-01-01',
): Promise<string> {
  const d = await store.data();
  if (!d) return refusal([NO_DATA]);
  // a discard rule is a real number or nothing
  const given = (v: unknown) => !(v === undefined || v === null || (typeof v === 'string' && v.trim() === ''));
  for (const [label, v] of [['below', input.discardBelow], ['above', input.discardAbove]] as const) {
    if (given(v) && !Number.isFinite(Number(v))) return refusal([`The discard ${label} value is not a number`]);
  }
  const parsed = parseBands(String(input.bands ?? ''));
  const check = checkProfileProposal({
    product: String(input.product ?? ''), kind: String(input.kind ?? ''), labelRange: { min: Number(input.rangeMin), max: Number(input.rangeMax) },
    source: String(input.source ?? ''), bands: parsed.bands.map((b) => ({ name: b.name, lo: b.lo, hi: b.hi, hours: b.hours, notAllowed: b.notAllowed })),
  });
  const cap = given(input.totalHours) ? Number(input.totalHours) : undefined;
  if (cap !== undefined && !(Number.isFinite(cap) && cap > 0)) parsed.problems.push('The total of hours over all bands is not a number above 0');
  const read = parseHandling(String(input.handling ?? ''));
  const handling = read.handling;
  parsed.problems.push(...read.problems);
  const reasons = [...parsed.problems, ...(check.ok ? [] : check.reasons)];
  if (reasons.length) return refusal(reasons);
  const value = {
    product: input.product.trim(), kind: input.kind as Kind, labelRange: { min: Number(input.rangeMin), max: Number(input.rangeMax) }, source: input.source.trim(),
    bands: parsed.bands,
    ...(cap !== undefined ? { totalHours: cap } : {}),
    ...(Object.keys(handling).length ? { handling } : {}),
    discard: given(input.discardBelow) || given(input.discardAbove)
      ? { ...(given(input.discardBelow) ? { below: Number(input.discardBelow) } : {}), ...(given(input.discardAbove) ? { above: Number(input.discardAbove) } : {}) }
      : null,
  };
  const list = await store.proposals();
  await store.saveProposals([...list.filter((p) => !(p.kind === 'profile' && p.target === value.product)), { id: `p-${value.product}-profile`, kind: 'profile', target: value.product, summary: `${parsed.bands.length} bands${cap !== undefined ? `, ${cap} hours in all` : ''}${handlingWords(handling)}, source: ${value.source}`, value, by, at: now }]);
  return `Proposed. It is not used until a named quality person accepts it on the Product screen: ${value.product}.`;
}

/** What a quality person's acceptance does: the profile gets the next version and the name of the person. */
export function acceptProfileProposal(p: CvProposal, acceptedBy: string, priorVersion: number): Profile {
  const v = p.value as { handling?: Handling; totalHours?: number; product: string; kind: Kind; labelRange: { min: number; max: number }; source: string; bands: BandInput[]; discard?: { below?: number; above?: number } | null };
  const bands: Band[] = v.bands.map((b, i) => ({
    id: `b${i + 1}`, name: b.name, lo: b.lo, loIncl: b.loIncl, hi: b.hi, hiIncl: b.hiIncl, hours: b.hours, ...(b.notAllowed ? { notAllowed: true } : {}),
  }));
  return { product: v.product, kind: v.kind, labelRange: v.labelRange, bands, discard: v.discard ?? null, source: v.source, version: priorVersion + 1, acceptedBy, ...(v.totalHours !== undefined ? { totalHours: v.totalHours } : {}), ...(v.handling ? { handling: v.handling } : {}) };
}

/** One text for an auditor: the lot, its allowance and totals, and every shipment with what a person decided. */
export function lotReport(d: CvData, lot: string): string | null {
  const j = judgeData(d);
  const res = j.lots[lot];
  if (!res) return null;
  const profile = j.allowance[lot];
  const released = new Set((d.holds ?? []).filter((h) => h.status === 'released').map((h) => h.ticket));
  const lines = [
    `Cold Verdict lot record. Lot ${lot}.`,
    lotStanding(res, released).line,
    ...(j.rejected[lot] ? [`The lot was rejected on ${j.rejected[lot].ticket} by ${j.rejected[lot].by}.`] : []),
    '',
    profile ? `Allowance: ${profile.product}, version ${profile.version}. Source: ${profile.source}.${profile.acceptedBy ? ` Accepted by ${profile.acceptedBy}.` : ' Not accepted.'}` : 'No allowance on file.',
    ...(profile?.bands ?? []).filter((b) => !isNotAllowed(b)).map((b) => `${b.name}: ${fix(res.ledger[b.id] ?? 0)} of ${b.hours} allowed hours used.`),
    ...(profile?.totalHours !== undefined ? [`All bands together: ${fix(outsideHours(res.ledger))} of ${profile.totalHours} allowed hours used.`] : []),
    ...(profile?.handling ? [`Rules about handling: ${handlingWords(profile.handling).replace(/^, /, '')}. Out of the range ${res.out?.times ?? 0} ${res.out?.times === 1 ? 'time' : 'times'}${res.out?.returned ? ', and seen back in it' : ''}.`] : []),
  ];
  for (const r of res.tickets) {
    const t = d.tickets.find((x) => x.id === r.id)!;
    const h = d.holds?.find((x) => x.ticket === r.id && x.status !== 'waiting');
    const span = r.analysis ? ` Readings from ${utc(new Date(r.analysis.start).toISOString())} to ${utc(new Date(r.analysis.end).toISOString())}.` : '';
    lines.push(
      '',
      `${t.id}. ${t.summary}. File ${t.fileName}.${span}`,
      `${r.numberLine}${r.verdict.verdict === 'cannot-judge' ? '' : ` Rule ${r.verdict.ruleLabel ?? r.verdict.ruleNo}. ${r.verdict.rule}`}${r.duplicateOf ? ` The same file as ${r.duplicateOf}, counted once.` : ''}`,
      h ? `${h.status === 'released' ? 'Released' : 'Rejected'} by ${h.decidedBy}${h.decidedAt ? ` at ${utc(h.decidedAt)}` : h.decidedOn ? ` on ${h.decidedOn}` : ''}. Reason: ${h.reason}` : 'No decision by a person.',
      `File fingerprint ${t.fingerprint}.`,
    );
  }
  return lines.join('\n');
}
