// What the screens and comments say. Presentation view swaps every outside name for plain words (BUILD.md, rule 16).
import { STOPS, type End, type RegistrySystem, type Route, type Stop } from './types';
import type { Rhythm, Odds } from './rhythm';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "3 Oct 2026", read in UTC so every person and every test sees the same day. */
export function fmtDay(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
/** "8 Dec 2026, 5:59 PM UTC" */
export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const h = d.getUTCHours();
  return `${fmtDay(iso)}, ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'} UTC`;
}
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Every outside name the app can show. With Presentation view on, none of them may appear. */
export const OUTSIDE_NAMES = ['GitHub', 'GitLab', 'gitlab.com', 'npm', 'PyPI', 'OSV', 'deps.dev', 'pip install', 'osv.dev', 'npmjs', 'pypi.org', 'github.com', 'crates.io', 'Maven Central', 'Go module index', 'go get', 'cargo add'];
const PLAIN: [RegExp, string][] = [
  [/\bnpm install\b/gi, 'install'], [/\bpip install\b/gi, 'install'], [/\bgo get\b/gi, 'install'], [/\bcargo add\b/gi, 'install'],
  [/\bcrates\.io\b/gi, 'the Rust registry'], [/\bMaven Central\b/g, 'the Java registry'], [/\bthe Go module index\b/g, 'the Go registry'],
  [/\bgithub\.com\b/gi, 'the code host'], [/\bGitHub\b/gi, 'the code host'], [/\bgitlab\.com\b/gi, 'the code host'], [/\bGitLab\b/gi, 'the code host'], [/\bpypi\.org\b/gi, 'the Python registry'], [/\bPyPI\b/gi, 'the Python registry'],
  [/\bnpmjs(\.com)?\b/gi, 'the package registry'], [/\bnpm\b/gi, 'the package registry'], [/\bosv\.dev\b/gi, 'the advisory list'], [/\bOSV\b/g, 'the advisory list'],
  [/\bdeps\.dev\b/gi, 'a public package index'],
];
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The names of one route that Presentation view hides: the project, its owner, its package, and any old address. */
export function namesOf(r: Route): string[] {
  const out: string[] = [];
  const add = (...xs: (string | undefined | null)[]) => { for (const x of xs) if (x && x.length > 1) out.push(x); };
  if (r.target.host === 'github') add(`${r.target.owner}/${r.target.repo}`, r.target.owner, r.target.repo);
  else if (r.target.host === 'gitlab') add(r.target.project, ...r.target.project.split('/'));
  else if (r.target.host !== 'osv') add(r.target.name);
  const old = /github\.com\/([^/]+)\/([^/]+)\//.exec(r.asked);
  if (old) add(`${old[1]}/${old[2]}`, old[1], old[2]);
  if (r.registry) add(r.registry.name);
  return [...new Set(out)].sort((a, b) => b.length - a.length);
}

export function scrub(text: string, names: string[]): string {
  // an install line keeps only its version: "pip install pydantic==2.14.2" becomes "Install version 2.14.2."
  let t = text.replace(/^(?:pip install|npm install|go get|cargo add|Maven:)\s+[^\s=@]+(?:==|@|:)(\S+)$/i, 'Install version $1.')
    .replace(/\b(?:pip install|npm install|go get|cargo add)\s+[^\s=@]+(?:==|@)(\S+)/gi, 'install version $1');
  for (const n of names) t = t.replace(new RegExp(`(^|[^A-Za-z0-9_])${escape(n)}(?=$|[^A-Za-z0-9_])`, 'gi'), (_m, pre) => `${pre}the project`);
  for (const [re, w] of PLAIN) t = t.replace(re, w);
  // a release tag of a package in the same project names that package: "plugin-legacy@8.2.5" (vite 24322) becomes
  // "version 8.2.5", "@scope/name@1.2" too
  t = t.replace(/(?:@[\w.-]+\/)?\b[A-Za-z][\w.-]*@v?(\d+\.\d[\w.+-]*)/g, 'version $1');
  return t.replace(/\bthe project (?=\d+\.\d)/g, 'version ').replace(/\bthe project\/the project\b/g, 'the project').replace(/\bthe project(,? the project)+\b/g, 'the project');
}

export function stopLabel(stop: Stop, end: End | null): string {
  if (end === 'wontfix') return 'Will not be fixed';
  if (end === 'pulled') return 'Release pulled';
  if (end === 'untraced') return 'Change not traced';
  return { reported: 'Reported', fixed: 'Fixed', released: 'Released', registry: 'On the registry' }[stop];
}

export type Group = 'arrived' | 'onTheWay' | 'notFixed' | 'stopped';
/** Arrived: on the registry, or released when the project has no package to look for. */
export function groupOf(r: Route): Group {
  if (r.end) return 'stopped';
  if (r.stop === 'registry' || (r.stop === 'released' && !!r.registryNote)) return 'arrived';
  if (r.stop === 'fixed' || r.stop === 'released') return 'onTheWay';
  return 'notFixed';
}
export const arrivedAt = (r: Route): string | null => r.registry?.at ?? r.released?.at ?? null;

/** With `thisWeek` (the default) only fixes that arrived in the last 7 days count as arrived; without it every arrived one does. */
export function summaryLine(routes: Route[], now: Date, thisWeek = true): string {
  const week = thisWeek ? now.getTime() - 7 * 864e5 : -Infinity;
  const arrived = routes.filter((r) => groupOf(r) === 'arrived' && (Date.parse(arrivedAt(r) ?? '') >= week || !thisWeek)).length;
  const waiting = routes.filter((r) => groupOf(r) === 'onTheWay').length;
  const open = routes.filter((r) => groupOf(r) === 'notFixed').length;
  const before = thisWeek ? routes.filter((r) => groupOf(r) === 'arrived').length - arrived : 0;
  const parts: string[] = [];
  if (arrived) parts.push(`${plural(arrived, 'fix', 'fixes')} arrived${thisWeek ? ' this week' : ''}.`);
  if (waiting) parts.push(`${waiting} ${waiting === 1 ? 'is' : 'are'} waiting for a release.`);
  if (open) parts.push(`${open} ${open === 1 ? 'is' : 'are'} not fixed yet.`);
  if (!arrived && before) parts.unshift('Nothing new this week.');
  if (before) parts.push(`${before} arrived before.`);
  return parts.length ? parts.join(' ') : routes.length ? 'Nothing new this week.' : 'Nothing is tracked yet.';
}

export interface StopView { key: Stop | 'waiting'; label: string; reached: boolean; date: string; detail: string }
export interface Advice {
  verdict: 'Wait' | 'Work around' | 'No need to wait' | 'Not sure' | 'Look first';
  why: string[];
}

export interface RouteView {
  title: string;
  source: string;
  href: string | null;
  lozenge: string;
  group: Group;
  stops: StopView[];
  advice: Advice | null;
  lines: string[];
  readLine: string;
  couldNotRead: string | null;
}

/** GitLab calls a pull request a merge request. */
export const changeWord = (r: Route) => (r.target.host === 'gitlab' ? 'merge request' : 'pull request');
const kindWord = (r: Route) => (r.kind === 'pull' ? changeWord(r) : r.kind === 'advisory' ? 'advisory' : r.kind === 'package' ? 'package' : 'issue');

export function rhythmLine(rh: Rhythm | null | undefined): string | null {
  if (!rh) return null;
  if (rh.tooFew) return 'Too few releases to tell when the next one comes.';
  const last = rh.lastDaysAgo === 0 ? 'today' : rh.lastDaysAgo === 1 ? '1 day ago' : `${rh.lastDaysAgo} days ago`;
  return `This project releases about every ${plural(rh.medianDays, 'day', 'days')} (middle half: ${rh.lowDays} to ${rh.highDays}). The last release was ${last}.`;
}
export function oddsLine(o: Odds | null | undefined, ageDays: number): string | null {
  if (!o) return null;
  if (o.tooFew) return 'Too few issues this old in this project to tell the odds.';
  const advice = o.inHundred < 10 ? ' Consider a workaround.' : '';
  return `Open for ${plural(ageDays, 'day', 'days')}. In this project ${o.inHundred} in 100 issues this old were closed as fixed within 30 days.${advice}`;
}

/**
 * Wait or work around (rule 11): one verdict from the route and the upstream project's own history, with the counts it
 * stands on. A fix that is out needs no wait; a fix waiting for a release waits, with when the project's usual gap says
 * the next one is due, but only when that rhythm is known (rule 26); an open issue gets "Work around" when under 10 in 100 issues this old in that project were fixed
 * within 30 days, and "Not sure" when there are too few such issues to tell.
 */
export const WAIT_IS_NOT_A_PROMISE = 'Not a promise: in past cases like this, about 8 in 10 fixes shipped within 30 days.';
/** Rule 30: "Wait" only when the project releases about this often or more often (tuned on study S5, held out on S2). */
export const WAIT_GAP_DAYS = 10;
export const SLOW_RELEASES = 'In past cases like this, 3 to 5 in 10 fixes shipped within 30 days.';
/** Rule 31: past this age a low fix rate is true of almost every project, so the card says that, not that this project is slow. */
export const OLD_ISSUE_DAYS = 30;
/**
 * Rule 35: "Work around" is advice from past cases, and says so. In study S5 over 9 in 10 "Work around" issues were not
 * fixed within 30 days: 236 of 242 on the backtest (GitHub), and 22 of 23 on the Jira work items of S4, held out.
 */
export const WORK_AROUND_IS_NOT_A_PROMISE = 'Not a promise: in past cases like this, over 9 in 10 were not fixed within 30 days.';
export const OLD_ISSUES_SELDOM_FIXED = 'Issues open this long are seldom fixed soon in any project: about 3 in 100 within 30 days.';

/**
 * Rule 56: the words a person sees for a verdict. On an open issue, "Work around" is the age based forecast, which study
 * S8 found no better than the plain rule that old issues are seldom fixed soon, so it is shown as a forecast: "Likely a
 * long wait". Where the fix was closed as not planned or its release withdrawn (ended), "Work around" is a fact and stays.
 */
export function shownVerdict(a: Pick<Advice, 'verdict'>, ended: boolean): string {
  return a.verdict === 'Work around' && !ended ? 'Likely a long wait' : a.verdict;
}

export function adviceOf(r: Route, o: { rhythm?: Rhythm | null; odds?: Odds | null; now: Date }): Advice | null {
  if (r.end === 'wontfix') return { verdict: 'Work around', why: ['It was closed as not planned. It will not be fixed.'] };
  if (r.end === 'pulled') return { verdict: 'Work around', why: ['The release was withdrawn. Work around it until a new one comes.'] };
  if (r.end === 'untraced') return { verdict: 'Look first', why: ['It was closed, but no change was found. Read it before you wait.'] };
  if (r.registry) { const line = installLine(r); return { verdict: 'No need to wait', why: [`It is out: ${r.registry.name} ${r.registry.version}.`, ...(line ? [line] : [])] }; }
  if (r.released) return { verdict: 'No need to wait', why: [`It is in ${r.released.tag}.`] };
  if (r.stop === 'fixed') {
    const rh = o.rhythm;
    // rule 26: "Wait" only with a known release rhythm (at least 4 release days). The backtest (study S5) found that a
    // fix in a project with too few releases seldom shipped within 30 days (4 of 46), and the held-out test on study S2
    // agreed (1 of 13). A second limit, "not more than two usual gaps late", was set on S5 too (3 of 17 shipped) but
    // failed the held-out test (47 of 77 shipped), so it was taken out; the card still says how late the release is.
    if (!rh || rh.tooFew) return { verdict: 'Not sure', why: ['The fix is made and waits for a release.', rh ? `Too few releases (${rh.count}) to tell when the next one comes.` : 'The release rhythm is not read yet.'] };
    const left = rh.medianDays - rh.lastDaysAgo;
    const when = left > 0 ? `By its usual gap, the next release is due in about ${plural(left, 'day', 'days')}.` : left === 0 ? 'By its usual gap, the next release is due about now.' : `The next release is ${plural(-left, 'day', 'days')} later than its usual gap.`;
    const from = `From its last ${rh.count} releases: one about every ${plural(rh.medianDays, 'day', 'days')}, the last ${rh.lastDaysAgo === 0 ? 'today' : `${plural(rh.lastDaysAgo, 'day', 'days')} ago`}.`;
    // rule 30: "Wait" only for a project that releases about every 10 days or more often. Under rule 26 alone, 19 of 49
    // "Wait" fixes in study S5 shipped within 30 days. Limits from 7 to 45 days were tried on S5; 10 days did best there
    // (9 of 12 shipped) and held on the S2 fixes it never saw (99 of 124, against 73 of 143 for slower projects)
    if (rh.medianDays > WAIT_GAP_DAYS) return { verdict: 'Not sure', why: ['The fix is made and waits for a release.', `It releases only about every ${plural(rh.medianDays, 'day', 'days')}, too seldom to count on.`, when, from, SLOW_RELEASES] };
    // rule 29: a rhythm is not a promise, so the card says how often it came true and never sounds surer than that
    return { verdict: 'Wait', why: ['The fix is made and waits for a release.', when, from, WAIT_IS_NOT_A_PROMISE] };
  }
  if (r.kind === 'package' || r.stop !== 'reported') return null;
  const age = r.reportedAt ? Math.floor((o.now.getTime() - Date.parse(r.reportedAt)) / 864e5) : 0;
  const od = o.odds;
  if (!od) return { verdict: 'Not sure', why: [`Open for ${plural(age, 'day', 'days')}. The project's history is not read yet.`] };
  if (od.tooFew) return { verdict: 'Not sure', why: [`Open for ${plural(age, 'day', 'days')}. Only ${od.cases} issues this old in this project, too few to tell.`] };
  const counts = `${od.inHundred} in 100 of ${od.cases} issues this old in this project were fixed within 30 days.`;
  // rule 31: for a new issue the project's own record is the evidence (in study S5, 2 of 30 such "Work around" issues
  // were fixed within 30 days, against 48 of 170 "Not sure"); for an old one, age alone says it, so the card says so
  return od.inHundred < 10
    ? { verdict: 'Work around', why: [`Open for ${plural(age, 'day', 'days')}.`, counts, age > OLD_ISSUE_DAYS ? OLD_ISSUES_SELDOM_FIXED : 'This project seldom fixes new issues this soon.', WORK_AROUND_IS_NOT_A_PROMISE] }
    : { verdict: 'Not sure', why: [`Open for ${plural(age, 'day', 'days')}.`, counts] };
}

export function routeView(r: Route, o: { presentation: boolean; now: Date; rhythm?: Rhythm | null; odds?: Odds | null; plainName?: string }): RouteView {
  const names = namesOf(r);
  const say = (s: string) => (o.presentation ? scrub(s, names) : s);
  const where = r.target.host === 'github' ? `${r.target.owner}/${r.target.repo}, ${kindWord(r)} ${r.target.number}`
    : r.target.host === 'gitlab' ? `${r.target.project}, ${kindWord(r)} ${r.target.number}`
    : r.target.host === 'osv' ? `advisory ${r.target.id}` : `${r.target.name} on ${r.target.host === 'npm' ? 'npm' : 'PyPI'}`;
  const source = o.presentation ? (r.target.host === 'github' || r.target.host === 'gitlab' ? `${o.plainName ?? 'an outside project'}, ${kindWord(r)} ${r.target.number}` : r.target.host === 'osv' ? 'a public advisory' : 'an outside package') : where;
  const reached = (s: Stop) => STOPS.indexOf(r.stop) >= STOPS.indexOf(s);
  const fixWord = r.fixed ? (r.fixed.pull ? `${changeWord(r)} ${r.fixed.pull}` : r.fixed.commit ? `change ${r.fixed.commit.slice(0, 7)}` : r.fixed.how === 'version' ? '' : 'merged') : '';
  const regWord = r.registry ? (o.presentation ? `version ${r.registry.version}` : `${r.registry.name} ${r.registry.version} on ${registryName(r.registry.system)}`) : '';
  let stops: StopView[];
  // rule 76: an advisory's fixed version can be out before the advisory; the stop says so, since its date reads after
  const earlyDays = r.kind === 'advisory' && r.registry?.at && r.reportedAt ? Math.round((Date.parse(r.reportedAt) - Date.parse(r.registry.at)) / 86_400_000) : 0;
  const regDetail = earlyDays > 0 ? `${regWord}, ${plural(earlyDays, 'day', 'days')} before the advisory` : regWord;
  if (r.kind === 'package') {
    stops = [
      { key: 'waiting', label: 'Waiting for', reached: true, date: '', detail: say(r.title) },
      { key: 'registry', label: 'On the registry', reached: reached('registry'), date: fmtDay(r.registry?.at), detail: regWord },
    ];
  } else {
    stops = [
      // rule 45: an advisory's first stop is when it was published, and its fixed stop names the version
      { key: 'reported', label: r.kind === 'advisory' ? 'Advisory published' : 'Reported', reached: true, date: fmtDay(r.reportedAt), detail: '' },
      { key: 'fixed', label: 'Fixed', reached: reached('fixed'), date: r.kind === 'advisory' ? '' : fmtDay(r.fixed?.at), detail: r.kind === 'advisory' && r.registry ? `in ${say(r.registry.version)}` : fixWord },
      ...(r.kind === 'advisory' ? [] : [{ key: 'released' as Stop, label: 'Released', reached: reached('released'), date: fmtDay(r.released?.at), detail: r.released ? say(r.released.tag) : '' }]),
      { key: 'registry', label: 'On the registry', reached: reached('registry'), date: fmtDay(r.registry?.at), detail: regDetail },
    ];
  }
  const early = r.kind === 'advisory' && r.registry?.at && r.reportedAt ? Math.round((Date.parse(r.reportedAt) - Date.parse(r.registry.at)) / 86_400_000) : 0;
  const lines = [...r.notes, ...(r.registryNote ? [r.registryNote] : []),
    ...(early > 0 ? [`The fixed version was on ${registryName(r.registry!.system)} ${plural(early, 'day', 'days')} before the advisory was published.`] : [])];
  // the release rhythm and the odds are in `advice`, with the verdict they lead to
  const host = r.target.host === 'github' ? 'GitHub' : r.target.host === 'gitlab' ? 'GitLab' : r.target.host === 'osv' ? 'OSV' : r.target.host === 'npm' ? 'npm' : 'PyPI';
  return {
    title: say(r.title),
    source,
    href: o.presentation ? null : r.url,
    lozenge: stopLabel(r.stop, r.end),
    group: groupOf(r),
    stops,
    advice: (() => { const ad = adviceOf(r, o); return ad ? { verdict: ad.verdict, why: ad.why.map(say) } : null; })(),
    lines: lines.map(say),
    readLine: say(`Read from ${host} on ${fmtTime(r.readAt)}.`),
    couldNotRead: r.couldNotRead ? say(`${r.couldNotRead} Showing the last good read, from ${fmtTime(r.readAt)}.`) : null,
  };
}

export function registryName(system: RegistrySystem): string {
  return { npm: 'npm', pypi: 'PyPI', go: 'the Go module index', cargo: 'crates.io', maven: 'Maven Central' }[system];
}

export function installLine(r: Route): string | null {
  if (!r.registry) return null;
  const { system, name, version } = r.registry;
  if (system === 'go') return `go get ${name}@${version}`;
  if (system === 'cargo') return `cargo add ${name}@${version}`;
  if (system === 'maven') return `Maven: ${name}:${version}`;
  return system === 'npm' ? `npm install ${name}@${version}` : `pip install ${name}==${version}`;
}

/** The install line a screen shows. Presentation view names no installer and no package, only the version. */
export function shownInstall(r: Route, presentation: boolean): string | null {
  const line = installLine(r);
  return line && presentation ? `install version ${r.registry!.version}` : line;
}

/**
 * The dashboard gadget: fixes that arrived in the last 7 days, fixes that arrived earlier (each with its install line,
 * newest first) and the ones still waiting, in their own order. "This week" is never stretched to fill the gadget.
 */
export function gadgetGroups<T extends { workItem: string; route: Route }>(items: T[], now: Date): { week: (T & { at: string; install: string | null })[]; earlier: (T & { at: string; install: string | null })[]; waiting: T[] } {
  const week: (T & { at: string; install: string | null })[] = [];
  const earlier: (T & { at: string; install: string | null })[] = [];
  const waiting: T[] = [];
  for (const it of items) {
    const at = arrivedAt(it.route);
    if (groupOf(it.route) === 'arrived' && at) {
      const row = { ...it, at, install: installLine(it.route) };
      const age = now.getTime() - Date.parse(at);
      (age >= 0 && age <= 7 * 864e5 ? week : earlier).push(row);
    } else waiting.push(it);
  }
  const newest = (a: { at: string }, b: { at: string }) => b.at.localeCompare(a.at);
  return { week: week.sort(newest), earlier: earlier.sort(newest), waiting };
}
