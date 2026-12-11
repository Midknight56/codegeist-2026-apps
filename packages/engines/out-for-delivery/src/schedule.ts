// The scheduler: one check per upstream item, shared by every work item that tracks it, at a pace set by its stop.
import type { Route, Tracker } from './types';

const MIN = 60_000;

/** When to read an item again. Null: never again (it arrived, or it ended). */
export function nextCheckAt(r: Route, now: Date): Date | null {
  if (r.end) return null;
  if (r.stop === 'registry') return null;
  if (r.stop === 'released') {
    if (r.registryNote) return null; // no package to look for: it arrived at Released
    const fresh = r.released && now.getTime() - Date.parse(r.released.at) < 2 * 60 * MIN;
    return new Date(now.getTime() + (fresh ? 5 : 60) * MIN);
  }
  if (r.stop === 'fixed') return new Date(now.getTime() + 60 * MIN);
  return new Date(now.getTime() + 6 * 60 * MIN);
}

export const FAIR_USE_BANNER = 'Monthly fair use reached. Checks and new reads pause until next month. Every screen still opens and shows the last good read, with its time.';
/** Rule 95: the one line a screen or Rovo gives past the cap, beside the last good read and its time. */
export const FAIR_USE_READS = 'Monthly fair use reached. New reads resume next month.';

/** The longest wait a queued read may carry: Forge allows delayInSeconds from 0 to 900. */
export const MAX_DELAY_SECONDS = 900;

/**
 * The upstream keys to read now: due or never read, each once, oldest due first, at most `maxPerRun`.
 * With `soonMs`, a read due within that time is planned too, in `soon`, with its wait in seconds (0 to 900),
 * so an hourly sweep still keeps a 5 minute rhythm (rule 93).
 */
export function planChecks(
  trackers: Tracker[],
  routes: Map<string, { route: Route; nextAt: string | null }>,
  now: Date,
  o: { meterOk: boolean; maxPerRun: number; soonMs?: number },
): { checks: string[]; soon: { key: string; at: string; delaySeconds: number }[]; banner: string | null } {
  if (!o.meterOk) return { checks: [], soon: [], banner: FAIR_USE_BANNER };
  const soonMs = Math.min(o.soonMs ?? 0, MAX_DELAY_SECONDS * 1000);
  const due = new Map<string, number>();
  const later = new Map<string, number>();
  for (const t of trackers) {
    if (due.has(t.key) || later.has(t.key)) continue;
    const saved = routes.get(t.key);
    if (!saved) { due.set(t.key, 0); continue; }
    if (saved.nextAt === null) continue;
    const at = Date.parse(saved.nextAt);
    if (at <= now.getTime()) due.set(t.key, at);
    else if (at - now.getTime() < soonMs) later.set(t.key, at);
  }
  const checks = [...due.entries()].sort((a, b) => a[1] - b[1]).slice(0, o.maxPerRun).map(([k]) => k);
  const soon = [...later.entries()].sort((a, b) => a[1] - b[1]).slice(0, Math.max(0, o.maxPerRun - checks.length))
    .map(([key, at]) => ({ key, at: new Date(at).toISOString(), delaySeconds: delayFor(at, now) }));
  return { checks, soon, banner: null };
}

/** Seconds from now to `at`, held to 0 to 900. */
export function delayFor(at: number, now: Date): number {
  return Math.max(0, Math.min(MAX_DELAY_SECONDS, Math.ceil((at - now.getTime()) / 1000)));
}
