// One stored record per upstream item: its last good route, when to read it next, and the two lines under it
// (when to expect a release, and the odds for an open issue). Shared by the page, the panel, Rovo and the scheduler.
import { kvs } from '@forge/kvs';
import { createHash } from 'node:crypto';
import {
  resolve, parseLink, targetKey, nextCheckAt, historyOf, oddsSample, oddsSearch, ReadError, FAIR_USE_READS,
  type Route, type Target, type Rhythm, type Odds, type Source,
} from '@cg/engine-out-for-delivery';
import { cachedSource, CapReached } from './reader';

/** Raised when what a record holds changes; an older record is read again, not shown. */
export const RECORD_VERSION = 4; // 4: GitLab records hold their history (rule 57)

export interface RouteRecord {
  v?: number;
  key: string;
  route: Route;
  nextAt: string | null;
  rhythm: Rhythm | null;
  odds: Odds | null;
  savedAt: string;
}

/**
 * Rule 95: past the site's monthly cap, no new outside read. The app sets this to the site meter. Every outside read
 * of the server goes through refresh, so this one gate covers the page, the panel, the glance, Rovo and events. A
 * sweep check passes `ungated`: it already read the meter itself, with 7.5 set aside for it (rule 94).
 */
let readGate: () => Promise<boolean> = async () => true;
export function setReadGate(gate: () => Promise<boolean>): void {
  readGate = gate;
}

const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 40);
export const routeKey = (key: string) => `od:route:${hash(key)}`;

export async function loadRecord(key: string): Promise<RouteRecord | null> {
  return ((await kvs.get(routeKey(key))) as RouteRecord | undefined) ?? null;
}
export async function saveRecord(rec: RouteRecord): Promise<void> {
  await kvs.set(routeKey(rec.key), rec);
}

/** The issue sample behind the odds, read once a month through the public search and kept in storage. */
async function cachedSample(src: Source, owner: string, repo: string, reportedAt: string, now: Date): Promise<any[] | null> {
  const cacheKey = `od:odds:${hash(`${owner}/${repo}`.toLowerCase())}:${oddsSearch(owner, repo, reportedAt, now).month}`;
  const kept = (await kvs.get(cacheKey)) as any[] | undefined;
  if (kept) return kept;
  const sample = await oddsSample(src, owner, repo, reportedAt, now);
  if (sample) await kvs.set(cacheKey, sample);
  return sample;
}

/**
 * Reads one upstream item again (only what may have changed) and stores it. A failed read keeps the last good route and
 * says what failed. With no stored route a failed read throws, so the screen can say so.
 */
export async function refresh(target: Target, o: { now?: Date; force?: boolean; src?: Source; ungated?: boolean } = {}): Promise<RouteRecord> {
  const now = o.now ?? new Date();
  const key = targetKey(target);
  const old = await loadRecord(key);
  if (!o.ungated && !(await readGate())) {
    if (old) return { ...old, route: { ...old.route, couldNotRead: FAIR_USE_READS } };
    throw new ReadError('limit', FAIR_USE_READS);
  }
  const src = o.src ?? cachedSource();
  let route: Route;
  try {
    route = await resolve(src, target, { now }, old?.route ?? null);
  } catch (e) {
    if (e instanceof CapReached) {
      if (old) return { ...old, route: { ...old.route, couldNotRead: 'The hourly read limit of this site was reached.' } };
      throw new ReadError('limit', 'Could not read it now: the hourly read limit of this site was reached. Try again in a few minutes.');
    }
    throw e;
  }
  if (route.couldNotRead && old) {
    const rec = { ...old, route, savedAt: now.toISOString() };
    await saveRecord(rec);
    return rec;
  }
  let rhythm: Rhythm | null = old?.rhythm ?? null;
  let odds: Odds | null = old?.odds ?? null;
  // rule 57: a gitlab.com project's history is read too (its releases or tags, and its issues)
  if (route.target.host === 'github' || route.target.host === 'gitlab') {
    if (old?.v !== RECORD_VERSION) { rhythm = null; odds = null; }
    if (!route.end && (route.stop === 'fixed' || route.stop === 'reported')) {
      const h = route.target.host === 'github' ? await historyOf(src, route, now, (o, r, at) => cachedSample(src, o, r, at, now)) : await historyOf(src, route, now);
      if (route.stop === 'fixed') rhythm = h.rhythm; else odds = h.odds;
    }
  }
  const next = nextCheckAt(route, now);
  const rec: RouteRecord = { v: RECORD_VERSION, key, route, nextAt: next ? next.toISOString() : null, rhythm, odds, savedAt: now.toISOString() };
  await saveRecord(rec);
  return rec;
}

/** A stored record younger than `maxAgeMs`, or a fresh read. */
export async function fresh(target: Target, maxAgeMs: number): Promise<RouteRecord> {
  const old = await loadRecord(targetKey(target));
  if (old && old.v === RECORD_VERSION && Date.now() - Date.parse(old.savedAt) < maxAgeMs && !old.route.couldNotRead) return old;
  return refresh(target);
}

export function targetOf(link: string): Target {
  const t = parseLink(link);
  if (!t) throw new ReadError('bad-link', 'Paste a public link: a GitHub issue or pull request, a GitLab issue or merge request, an npm or PyPI version page, or an advisory id.');
  return t;
}
