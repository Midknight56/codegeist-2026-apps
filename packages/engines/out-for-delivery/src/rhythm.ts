// When to expect it, wait or work around, and dead wait. Each answers "too few to tell" below its floor, never a figure.
const DAY = 864e5;

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export type Rhythm = { tooFew: true; count: number } | { tooFew: false; count: number; medianDays: number; lowDays: number; highDays: number; lastDaysAgo: number };

/** From the publish dates of a project's full releases: the usual gap between release days, its middle half, and how long ago the last one was. */
export function releaseRhythm(publishedAt: string[], now: Date, floor = 4): Rhythm {
  // several releases on one day (one for each supported line) are one release day
  const days = [...new Set(publishedAt.map((s) => Date.parse(s)).filter((x) => Number.isFinite(x) && x <= now.getTime()).map((x) => Math.floor(x / DAY)))];
  const t = days.sort((a, b) => a - b).slice(-30).map((d) => d * DAY);
  if (t.length < floor) return { tooFew: true, count: t.length };
  const gaps = t.slice(1).map((x, i) => (x - t[i]) / DAY).sort((a, b) => a - b);
  return {
    tooFew: false,
    count: t.length,
    medianDays: Math.round(quantile(gaps, 0.5)),
    lowDays: Math.round(quantile(gaps, 0.25)),
    highDays: Math.round(quantile(gaps, 0.75)),
    lastDaysAgo: Math.floor((now.getTime() - t[t.length - 1]) / DAY),
  };
}

export type Odds = { tooFew: true; cases: number } | { tooFew: false; cases: number; inHundred: number };
interface IssueAges { created_at: string; closed_at: string | null; state_reason?: string | null; pull_request?: unknown }

/**
 * Of the project's issues that were still open at this age, how many in 100 were closed as fixed in the next 30 days.
 * Only issues old enough for the full 30 days to be seen count. A close as not planned is not a fix.
 */
export function waitOdds(sample: IssueAges[], ageDays: number, now: Date, floor = 30, windowDays = 30): Odds {
  let atRisk = 0;
  let fixed = 0;
  for (const i of sample) {
    if (i.pull_request) continue;
    const c = Date.parse(i.created_at);
    if (!Number.isFinite(c) || now.getTime() - c < (ageDays + windowDays) * DAY) continue;
    const closed = i.closed_at ? Date.parse(i.closed_at) : null;
    const ageAtClose = closed === null ? null : (closed - c) / DAY;
    if (ageAtClose !== null && ageAtClose < ageDays) continue;
    atRisk++;
    if (ageAtClose !== null && ageAtClose < ageDays + windowDays && (i.state_reason ?? 'completed') === 'completed') fixed++;
  }
  if (atRisk < floor) return { tooFew: true, cases: atRisk };
  return { tooFew: false, cases: atRisk, inHundred: Math.round((100 * fixed) / atRisk) };
}

/**
 * Dead wait: calendar days between the fix arriving and the first time a person touched the work item after it.
 * Zero when someone touched it on the same day. Counts to today when nobody has.
 */
export function deadWaitDays(arrivedAt: string, touches: string[], now: Date): number {
  const a = Date.parse(arrivedAt);
  const after = touches.map((s) => Date.parse(s)).filter((x) => Number.isFinite(x) && x >= a).sort((x, y) => x - y)[0];
  const end = after ?? now.getTime();
  // calendar days (UTC), so a touch the next morning is one day, not zero
  const d = (x: number) => Math.floor(x / DAY);
  return Math.max(0, d(end) - d(a));
}
