// The upstream project's own history behind "wait or work around": its release rhythm (for a fix waiting for a release)
// and the odds for an open issue of this age. Pure reads through a Source, so the app, the saved examples and the
// recorder use the same addresses. The app keeps the issue sample in storage for a month.
import { releaseRhythm, waitOdds, type Rhythm, type Odds } from './rhythm';
import type { Route, Source } from './types';
import { looksEarly } from './tags';

const API = 'https://api.github.com';
const GL = 'https://gitlab.com/api/v4';
const glId = (project: string) => encodeURIComponent(project);
const DAY = 864e5;

/** The release days of the project's full releases, from the first page of its release list. */
export async function rhythmFrom(src: Source, owner: string, repo: string, now: Date): Promise<Rhythm | null> {
  try {
    let a = await src.get(`${API}/repos/${owner}/${repo}/releases?per_page=100&page=1`);
    // rule 69: a page that cannot be sent in time is read 30, then 10, releases a page
    if (a.status >= 502 && a.status <= 504) a = await src.get(`${API}/repos/${owner}/${repo}/releases?per_page=30&page=1`);
    if (a.status >= 502 && a.status <= 504) a = await src.get(`${API}/repos/${owner}/${repo}/releases?per_page=10&page=1`);
    if (a.status !== 200 || !Array.isArray(a.json)) return null;
    return releaseRhythm((a.json as any[]).filter((x) => !x.draft && !x.prerelease && x.published_at).map((x) => String(x.published_at)), now);
  } catch { return null; }
}

/** Rule 57: the release days of a gitlab.com project's full releases (an upcoming release does not count). */
export async function rhythmFromGitLab(src: Source, project: string, now: Date): Promise<Rhythm | null> {
  try {
    const a = await src.get(`${GL}/projects/${glId(project)}/releases?per_page=100`);
    if (a.status !== 200 || !Array.isArray(a.json)) return null;
    const days = (a.json as any[]).filter((x) => !x.upcoming_release && x.released_at).map((x) => String(x.released_at));
    if (days.length) return releaseRhythm(days, now);
    // many gitlab.com projects publish tags and no GitLab releases: the tag dates are their release days (early tags left out)
    const t = await src.get(`${GL}/projects/${glId(project)}/repository/tags?per_page=100`);
    if (t.status !== 200 || !Array.isArray(t.json)) return null;
    return releaseRhythm((t.json as any[]).filter((x) => !looksEarly(String(x.name))).map((x) => String(x.created_at ?? x.commit?.created_at ?? '')).filter(Boolean), now);
  } catch { return null; }
}

/** Rule 57: up to 300 issues of a gitlab.com project created in the same year as the GitHub search (oddsSearch). */
export async function oddsSampleGitLab(src: Source, project: string, reportedAt: string, now: Date): Promise<any[] | null> {
  const age = Math.floor((now.getTime() - Date.parse(reportedAt)) / DAY);
  const end = new Date(now.getTime() - (age + 30) * DAY);
  const start = new Date(end.getTime() - 365 * DAY);
  const sample: any[] = [];
  for (let page = 1; page <= 3; page++) {
    const a = await src.get(`${GL}/projects/${glId(project)}/issues?created_after=${start.toISOString().slice(0, 10)}&created_before=${end.toISOString().slice(0, 10)}&order_by=created_at&sort=desc&per_page=100&page=${page}`);
    if (a.status !== 200 || !Array.isArray(a.json)) { if (page === 1) return null; break; }
    const items = (a.json as any[]).map((x) => ({ created_at: x.created_at, closed_at: x.closed_at ?? null }));
    sample.push(...items);
    if (items.length < 100) break;
  }
  return sample;
}

/** The search for the project's issues created in the year before this one reached its age; the month names the sample. */
export function oddsSearch(owner: string, repo: string, reportedAt: string, now: Date): { month: string; age: number; url: (page: number) => string } {
  const age = Math.floor((now.getTime() - Date.parse(reportedAt)) / DAY);
  const end = new Date(now.getTime() - (age + 30) * DAY);
  const start = new Date(end.getTime() - 365 * DAY);
  const q = encodeURIComponent(`repo:${owner}/${repo} is:issue created:${start.toISOString().slice(0, 10)}..${end.toISOString().slice(0, 10)}`);
  return { month: end.toISOString().slice(0, 7), age, url: (page) => `${API}/search/issues?q=${q}&per_page=100&sort=created&order=desc&page=${page}` };
}

/** Up to 300 issues: few issues stay open to a great age, so one page of 100 is often too few to tell. Null when not read. */
export async function oddsSample(src: Source, owner: string, repo: string, reportedAt: string, now: Date): Promise<any[] | null> {
  const s = oddsSearch(owner, repo, reportedAt, now);
  const sample: any[] = [];
  for (let page = 1; page <= 3; page++) {
    const a = await src.get(s.url(page));
    if (a.status !== 200) { if (page === 1) return null; break; }
    const items = (a.json?.items ?? []) as any[];
    sample.push(...items);
    if (items.length < 100) break;
  }
  return sample;
}

/** Both history reads for a route, as the card and Rovo need them: rhythm while fixed, odds while reported. */
export async function historyOf(src: Source, r: Route, now: Date, sample?: (owner: string, repo: string, reportedAt: string) => Promise<any[] | null>): Promise<{ rhythm: Rhythm | null; odds: Odds | null }> {
  if (r.end) return { rhythm: null, odds: null };
  if (r.target.host === 'gitlab') {
    const project = r.target.project;
    if (r.stop === 'fixed') return { rhythm: await rhythmFromGitLab(src, project, now), odds: null };
    if (r.stop === 'reported' && r.reportedAt) {
      try {
        const got = await oddsSampleGitLab(src, project, r.reportedAt, now);
        const age = Math.floor((now.getTime() - Date.parse(r.reportedAt)) / DAY);
        return { rhythm: null, odds: got ? waitOdds(got, age, now) : null };
      } catch { return { rhythm: null, odds: null }; }
    }
    return { rhythm: null, odds: null };
  }
  if (r.target.host !== 'github') return { rhythm: null, odds: null };
  const { owner, repo } = r.target;
  if (r.stop === 'fixed') return { rhythm: await rhythmFrom(src, owner, repo, now), odds: null };
  if (r.stop === 'reported' && r.reportedAt) {
    try {
      const got = sample ? await sample(owner, repo, r.reportedAt) : await oddsSample(src, owner, repo, r.reportedAt, now);
      return { rhythm: null, odds: got ? waitOdds(got, oddsSearch(owner, repo, r.reportedAt, now).age, now) : null };
    } catch { return { rhythm: null, odds: null }; }
  }
  return { rhythm: null, odds: null };
}

/**
 * The route as it stood on day t, for a backtest: every stop reached after t is taken away, and an end (not planned,
 * withdrawn, untraced) is not known yet. Null when the upstream item did not exist on that day.
 */
export function routeAsOf(r: Route, t: Date): Route | null {
  const at = t.getTime();
  if (!r.reportedAt || Date.parse(r.reportedAt) > at) return null;
  const fixed = r.fixed && Date.parse(r.fixed.at) <= at ? r.fixed : null;
  const released = fixed && r.released && Date.parse(r.released.at) <= at ? r.released : null;
  const registry = released && r.registry && r.registry.at && Date.parse(r.registry.at) <= at ? r.registry : null;
  return { ...r, fixed, released, registry, end: null, reopened: false, stop: registry ? 'registry' : released ? 'released' : fixed ? 'fixed' : 'reported' };
}
