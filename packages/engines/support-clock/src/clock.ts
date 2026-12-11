import { plural, runChecks, refusal, type Check } from '@cg/kit';
import { supportEnd, daysBetween, dayOf, isIsoDate, type SupportEnd } from './date';
import { matchRelease } from './version';
import { DEFAULT_SETTINGS, type Component, type Decision, type ExceptionRequest, type Product, type Release, type Settings } from './types';

export type Lane = 'past' | 'd30' | 'd90' | 'd180' | 'later' | 'none';
export const LANE_NAMES: Record<Lane, string> = { past: 'Past support', d30: 'Within 30 days', d90: 'Within 90 days', d180: 'Within 180 days', later: 'Later', none: 'No date published' };
export const LANES: Lane[] = ['past', 'd30', 'd90', 'd180', 'later', 'none'];

export interface ClockItem {
  component: Component;
  release?: Release;
  end: SupportEnd;
  /** days from the "as of" day to the support end. Null when there is no date */
  daysLeft: number | null;
  lane: Lane;
  held: 'exception' | 'retired' | null;
  /** an exception was given, and its own end date has passed */
  exceptionEnded: boolean;
  display: 'red' | 'amber' | 'ok' | 'held' | 'grey' | 'done';
  label: string;
  /** should have an upgrade work item by now: inside its lead time and not held */
  needsWorkItem: boolean;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDate = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

export function laneOf(daysLeft: number | null, endedUndated: boolean): Lane {
  if (daysLeft === null) return endedUndated ? 'past' : 'none';
  if (daysLeft <= 0) return 'past';
  if (daysLeft <= 30) return 'd30';
  if (daysLeft <= 90) return 'd90';
  if (daysLeft <= 180) return 'd180';
  return 'later';
}

/** The release of a component: the one named on it, else found by matching the typed version. */
export function releaseOf(c: Component, product: Product | undefined): Release | undefined {
  if (!product) return undefined;
  if (c.release) return product.releases.find((r) => r.name === c.release);
  return matchRelease(product, c.version).release;
}

export function evaluate(c: Component, product: Product | undefined, asOf: string, settings: Settings = DEFAULT_SETTINGS): ClockItem {
  const release = releaseOf(c, product);
  const end = supportEnd(release, { paidExtended: c.paidExtended, typed: c.typedDate });
  const d = c.decision;
  if (d?.kind === 'retired') {
    return { component: c, release, end, daysLeft: null, lane: 'none', held: 'retired', exceptionEnded: false, display: 'done', label: `Retired on ${fmtDate(d.date)}`, needsWorkItem: false };
  }
  const daysLeft = end.date ? daysBetween(asOf, end.date) : null;
  const lane = laneOf(daysLeft, end.endedUndated);
  const exc = d?.kind === 'exception' ? d : undefined;
  // an exception holds from the day it was decided to its end day, not on a day before anyone had decided it
  const excActive = !!exc && dayOf(asOf) >= dayOf(exc.decidedAt) && dayOf(asOf) <= dayOf(exc.until);
  const exceptionEnded = !!exc && dayOf(asOf) > dayOf(exc.until);
  let display: ClockItem['display'];
  let label: string;
  if (excActive && exc) {
    display = 'held';
    label = `Exception until ${fmtDate(exc.until)}, approved by ${exc.approver}`;
  } else if (lane === 'past') {
    display = 'red';
    label = end.date ? `Support ended on ${fmtDate(end.date)}` : 'Support ended (no date published)';
    if (exceptionEnded && exc) label += `. The exception ended on ${fmtDate(exc.until)}`;
  } else if (lane === 'none') {
    display = 'grey';
    label = 'No date published';
  } else {
    display = lane === 'later' ? 'ok' : 'amber';
    label = `Support ends on ${fmtDate(end.date as string)} (${plural(daysLeft as number, 'day')} left)`;
  }
  const lead = settings.leadDays[c.matters];
  const needsWorkItem = !excActive && (lane === 'past' || (daysLeft !== null && daysLeft <= lead));
  return { component: c, release, end, daysLeft, lane, held: excActive ? 'exception' : null, exceptionEnded, display, label, needsWorkItem };
}

export interface Summary {
  total: number;
  past: number;
  /** more that end within 90 days (not counting those already past) */
  soon: number;
  noDate: number;
  heldByException: number;
  line: string;
}

/** "61 components. 14 are past end of support. 9 more end within 90 days." Retired components are not counted. */
export function summarize(items: ClockItem[]): Summary {
  const live = items.filter((i) => i.held !== 'retired');
  // what an exception holds is its own count, until the exception ends
  const open = live.filter((i) => i.held !== 'exception');
  const past = open.filter((i) => i.lane === 'past').length;
  const soon = open.filter((i) => i.lane === 'd30' || i.lane === 'd90').length;
  const noDate = open.filter((i) => i.lane === 'none').length;
  const heldByException = live.filter((i) => i.held === 'exception').length;
  return {
    total: live.length, past, soon, noDate, heldByException,
    line: `${plural(live.length, 'component')}. ${past} ${past === 1 ? 'is' : 'are'} past end of support. ${soon} more end within 90 days.`,
  };
}

export function byLane(items: ClockItem[]): Record<Lane, ClockItem[]> {
  const out = Object.fromEntries(LANES.map((l) => [l, [] as ClockItem[]])) as Record<Lane, ClockItem[]>;
  for (const i of items) if (!i.held) out[i.lane].push(i);
  for (const l of LANES) out[l].sort((a, b) => (a.daysLeft ?? 1e9) - (b.daysLeft ?? 1e9) || a.component.name.localeCompare(b.component.name));
  return out;
}

// ---------- the three ends ----------
export interface ExceptionInput { reason: string; approver: string; decidedAt: string; until: string }

export function exceptionChecks(settings: Settings = DEFAULT_SETTINGS): Check<ExceptionInput>[] {
  return [
    (x) => (x.reason.trim() ? null : 'A reason is needed'),
    (x) => (x.approver.trim() ? null : 'A named approver is needed'),
    (x) => (isIsoDate(x.until) ? null : 'The end date must be a real day like 2027-03-31'),
    (x) => (isIsoDate(x.decidedAt) ? null : 'The day of the decision must be a real day like 2026-12-15'),
    (x) => (isIsoDate(x.until) && isIsoDate(x.decidedAt) && daysBetween(x.decidedAt, x.until) <= 0 ? 'The end date must be after the day of the decision' : null),
    (x) => {
      if (!isIsoDate(x.until) || !isIsoDate(x.decidedAt)) return null;
      const n = daysBetween(x.decidedAt, x.until);
      return n > settings.exceptionMaxDays ? `The end date is ${n} days away. An exception may run at most ${settings.exceptionMaxDays} days` : null;
    },
  ];
}

export function makeException(x: ExceptionInput, settings: Settings = DEFAULT_SETTINGS): { ok: true; decision: Decision } | { ok: false; refusal: string; reasons: string[] } {
  const r = runChecks(x, exceptionChecks(settings));
  if (!r.ok) return { ok: false, refusal: refusal(r.reasons), reasons: r.reasons };
  return { ok: true, decision: { kind: 'exception', reason: x.reason.trim(), approver: x.approver.trim(), decidedAt: x.decidedAt, until: x.until } };
}

/** "Upgraded" is accepted only when the new release is in support after the "as of" day. */
export function confirmUpgrade(product: Product, newVersion: string, asOf: string, o: { paidExtended?: boolean } = {}): { ok: true; release: Release } | { ok: false; reason: string } {
  if (!isIsoDate(asOf)) return { ok: false, reason: `The "as of" day "${asOf}" is not a real day, so the upgrade cannot be confirmed.` };
  const m = matchRelease(product, newVersion);
  if (!m.release) return { ok: false, reason: `No release of ${product.label} matches "${newVersion}".` };
  const end = supportEnd(m.release, o);
  if (!end.date || !isIsoDate(end.date)) return { ok: false, reason: `${product.label} ${m.release.name} has no published support end date, so it cannot be confirmed as in support.` };
  if (daysBetween(asOf, end.date) <= 0) return { ok: false, reason: `${product.label} ${m.release.name} is also past support (ended ${fmtDate(end.date)}).` };
  return { ok: true, release: m.release };
}

export function applyUpgrade(c: Component, release: Release, asOf: string, by?: string): Component {
  return { ...c, version: release.name, release: release.name, decision: { kind: 'upgraded', date: asOf, toRelease: release.name, by } };
}

// ---------- work items: one per component, never two ----------
export function planWorkItems(items: ClockItem[], existing: Record<string, string> | Set<string>): ClockItem[] {
  const has = (id: string) => (existing instanceof Set ? existing.has(id) : id in existing);
  const seen = new Set<string>();
  const out: ClockItem[] = [];
  for (const i of items) {
    if (!i.needsWorkItem || has(i.component.id) || seen.has(i.component.id)) continue;
    seen.add(i.component.id);
    out.push(i);
  }
  return out;
}

export function workItemText(i: ClockItem, product: Product | undefined): { summary: string; description: string } {
  const label = product?.label ?? i.component.product;
  const rel = i.release?.name ?? i.component.version;
  return {
    summary: `Move ${i.component.name} off ${label} ${rel}`,
    description: [
      `${i.component.name} runs ${label} ${i.component.version}.`,
      i.end.date ? `Support end date: ${fmtDate(i.end.date)} (${i.end.kind === 'eoes' ? 'paid extended support' : i.end.kind === 'typed' ? 'typed by a person' : 'published by the maker'}).` : 'No support end date is published.',
      i.label + '.',
      `Owner: ${i.component.owner ?? 'not set'}. Where: ${i.component.where ?? 'not set'}.`,
      ...(product ? [`Source: https://endoflife.date/${product.name}`] : []),
      'Ways to end this: upgrade, retire, or record an exception with a reason, a named approver and an end date.',
    ].join('\n'),
  };
}

// ---------- an exception is asked for first, and approved by a named person ----------
export type RequestResult = { ok: true; request: ExceptionRequest } | { ok: false; refusal: string; reasons: string[] };
/** The action "request an exception": no reason, or an end date past the limit, is refused. It creates a request that holds nothing. */
export function requestException(x: { componentId: string; reason: string; decidedAt: string; until: string }, settings: Settings = DEFAULT_SETTINGS): RequestResult {
  // the approver is not known yet, so the checks run with a placeholder name that always passes
  const r = runChecks({ reason: x.reason, approver: 'pending', decidedAt: x.decidedAt, until: x.until }, exceptionChecks(settings));
  if (!r.ok) return { ok: false, refusal: refusal(r.reasons), reasons: r.reasons };
  return { ok: true, request: { state: 'requested', componentId: x.componentId, reason: x.reason.trim(), requestedOn: x.decidedAt, until: x.until } };
}

/** The approver approves in the app. The limit counts from the day of approval. */
export function approveException(req: ExceptionRequest, approver: string, approvedOn: string, settings: Settings = DEFAULT_SETTINGS): { ok: true; decision: Decision } | { ok: false; refusal: string; reasons: string[] } {
  const made = makeException({ reason: req.reason, approver, decidedAt: approvedOn, until: req.until }, settings);
  return made.ok ? { ok: true, decision: made.decision } : { ok: false, refusal: made.refusal, reasons: made.reasons };
}

// ---------- the list the agent and the tool answer with ----------
export function listEnding(items: ClockItem[], days: number): { ending: ClockItem[]; pastCount: number; line: string } {
  if (!Number.isFinite(days) || days <= 0) throw new Error('The number of days must be more than 0.');
  // the same rule as the board: what is retired, or held by an exception, is not counted
  const live = items.filter((i) => i.held !== 'retired' && i.held !== 'exception');
  const ending = live.filter((i) => i.daysLeft !== null && i.daysLeft > 0 && i.daysLeft <= days).sort((a, b) => (a.daysLeft as number) - (b.daysLeft as number) || a.component.name.localeCompare(b.component.name));
  const pastCount = live.filter((i) => i.lane === 'past').length;
  return { ending, pastCount, line: `${plural(ending.length, 'component')} ${ending.length === 1 ? 'ends' : 'end'} within ${days} days. ${pastCount} ${pastCount === 1 ? 'is' : 'are'} already past end of support.` };
}
