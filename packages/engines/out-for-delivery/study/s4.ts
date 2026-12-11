// Study S4, the Jira side: public Jira sites read with no account. First Apache's (issues.apache.org/jira, Jira Data
// Center) and Red Hat's (redhat.atlassian.net, Jira Cloud); widened on 9 Dec 2026 to every other public Jira site that
// answered a search with no account (MongoDB, MariaDB, Atlassian's own, XWiki, Whamcloud, Qt, Moodle, Liferay,
// SonarSource, OpenMRS, Percona, Rubin Observatory, Hibernate, ONAP, Sakai). Jira issues that say "upstream" and name an
// issue or pull request in a GitHub project (not the site's own organisation), with words that say they wait on it. The
// app's engine follows each named fix; then, on the Jira issue, the first comment by a person or the resolution after
// the fix could be installed. This is the gap Out for Delivery closes: the work item learns of the fix that day.
// Status names come in the site's default language for a reader with no account (some Cloud sites answer in Chinese),
// so each row also carries Jira's own status group: new, indeterminate (in progress) or done. Read only, one Jira page a second.
//   npx esbuild study/s4.ts --bundle --platform=node --format=esm --outfile=<scratch>/s4.mjs && node <scratch>/s4.mjs <cacheDir> <outDir>
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolve, parseLink, targetKey, type Route } from '../src/index';
import { reader, quantile, days, pct, writeJson, csv } from './common';

const [cacheDir, outDir, pagesArg] = process.argv.slice(2);
const PAGES = Number(pagesArg || 20);
const NOW = new Date();
const MAX_UPSTREAM = 3;
// S7: S4_MODE=leftout reads a random sample (seeded, so it repeats) of the work items the 3-per-project cap left out,
// to measure how many more had the fix arrive while open. S4_SAMPLE sets the sample size (default 300).
const MODE = process.env.S4_MODE === 'leftout' ? 'leftout' : 'main';
const SAMPLE = Number(process.env.S4_SAMPLE || 300);
const PREFIX = MODE === 'leftout' ? 'S7-leftout' : 'S4';
// each site: its name, its address, Data Center (pages by start) or Cloud (pages by token), and the GitHub owners that are the site's own projects
const SITES: { name: string; url: string; cloud: boolean; own: string[] }[] = [
  { name: 'apache', url: 'https://issues.apache.org/jira', cloud: false, own: ['apache'] },
  { name: 'redhat', url: 'https://redhat.atlassian.net', cloud: true, own: [] },
  { name: 'mongodb', url: 'https://jira.mongodb.org', cloud: false, own: ['mongodb', 'mongodb-js', 'mongodb-labs'] },
  { name: 'mariadb', url: 'https://jira.mariadb.org', cloud: false, own: ['mariadb', 'mariadb-corporation'] },
  { name: 'atlassian', url: 'https://jira.atlassian.com', cloud: false, own: ['atlassian', 'atlassian-labs'] },
  { name: 'xwiki', url: 'https://jira.xwiki.org', cloud: false, own: ['xwiki', 'xwiki-contrib'] },
  { name: 'whamcloud', url: 'https://jira.whamcloud.com', cloud: false, own: ['whamcloud'] },
  { name: 'qt', url: 'https://qt-project.atlassian.net', cloud: true, own: ['qt', 'qt-labs'] },
  { name: 'moodle', url: 'https://moodle.atlassian.net', cloud: true, own: ['moodle', 'moodlehq'] },
  { name: 'liferay', url: 'https://liferay.atlassian.net', cloud: true, own: ['liferay'] },
  { name: 'sonarsource', url: 'https://sonarsource.atlassian.net', cloud: true, own: ['sonarsource'] },
  { name: 'openmrs', url: 'https://openmrs.atlassian.net', cloud: true, own: ['openmrs'] },
  { name: 'percona', url: 'https://perconadev.atlassian.net', cloud: true, own: ['percona', 'percona-lab'] },
  { name: 'rubin', url: 'https://rubinobs.atlassian.net', cloud: true, own: ['lsst', 'lsst-sqre', 'lsst-dm'] },
  { name: 'hibernate', url: 'https://hibernate.atlassian.net', cloud: true, own: ['hibernate'] },
  { name: 'onap', url: 'https://lf-onap.atlassian.net', cloud: true, own: ['onap'] },
  { name: 'sakai', url: 'https://sakaiproject.atlassian.net', cloud: true, own: ['sakaiproject'] },
];
const logFile = join(outDir, MODE === 'leftout' ? 's7-leftout-run.log' : 's4-run.log');
const log = (s: string) => { const line = `${new Date().toISOString()} ${s}`; console.log(line); appendFileSync(logFile, `${line}\n`); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Words that say a Jira issue waits on the outside item; the text search of Jira is loose, so each issue is checked again below
const JQL = 'text ~ "github.com" AND text ~ "upstream" AND created >= "2023-12-01" ORDER BY created DESC';
const WAIT_RE = /\b(upstream|blocked|block(?:s|ing)? (?:on|by)|wait(?:s|ing)? (?:on|for)|depends? on|once .{0,40}(?:released|merged|fixed)|until .{0,40}(?:released|merged|fixed)|fixed in|bump|upgrade to)\b/i;
const URL_RE = /https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/(issues|pull)\/(\d+)/g;
// accounts that post for machines on Apache's Jira
const BOT_RE = /bot\b|hudson|jenkins|subversion and git|asf infra|githubbot|automation/i;

function upstreamLinks(text: string, own: string[]): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(URL_RE)) {
    if (own.includes(m[1].toLowerCase())) continue; // the site's own repositories are the project itself
    const url = `https://github.com/${m[1]}/${m[2]}/${m[3]}/${m[4]}`;
    if (!out.some((x) => x.toLowerCase() === url.toLowerCase())) out.push(url);
  }
  return out;
}

interface JiraIssue { site: string; key: string; url: string; project: string; summary: string; created: string; resolved: string | null; status: string; statusGroup: string; links: string[]; comments: { at: string; who: string }[]; commentsCut: boolean }

async function main() {
  const r = reader(cacheDir, log);
  const issues: JiraIssue[] = [];
  const totals: Record<string, number> = {};
  const FIELDS = 'summary,description,comment,created,resolutiondate,status,project';
  const take = (site: (typeof SITES)[number], it: any) => {
    const f = it.fields ?? {};
    const comments = (f.comment?.comments ?? []) as any[];
    // Jira Cloud gives rich text as a document; every link in it is in the JSON text, so one search over it finds them
    const text = [typeof f.description === 'string' ? f.description : JSON.stringify(f.description ?? ''), ...comments.map((c) => (typeof c.body === 'string' ? c.body : JSON.stringify(c.body ?? '')))].join(' ');
    const links = upstreamLinks(text, site.own);
    if (!links.length || !WAIT_RE.test(text)) return;
    issues.push({
      site: site.url, key: it.key, url: `${site.url}/browse/${it.key}`, project: `${site.name}:${String(f.project?.key ?? '')}`, summary: String(f.summary ?? '').slice(0, 160),
      created: String(f.created), resolved: f.resolutiondate ? String(f.resolutiondate) : null, status: String(f.status?.name ?? ''), statusGroup: String(f.status?.statusCategory?.key ?? ''), links,
      comments: comments.filter((c) => c.author?.accountType !== 'app' && !BOT_RE.test(`${c.author?.displayName ?? ''} ${c.author?.name ?? ''}`)).map((c) => ({ at: String(c.created), who: String(c.author?.accountId ?? c.author?.name ?? '') })),
      commentsCut: (f.comment?.total ?? 0) > comments.length,
    });
  };
  for (const site of SITES) {
    let token = '';
    totals[site.name] = 0;
    for (let page = 0; page < PAGES; page++) {
      const cachedBefore = r.cached;
      const a = site.cloud
        ? await r.raw(`${site.url}/rest/api/3/search/jql?jql=${encodeURIComponent(JQL)}&maxResults=100&fields=${FIELDS}${token ? `&nextPageToken=${encodeURIComponent(token)}` : ''}`)
        : await r.raw(`${site.url}/rest/api/2/search?jql=${encodeURIComponent(JQL)}&startAt=${page * 100}&maxResults=100&fields=${FIELDS}`);
      if (a.status !== 200) { log(`${site.name} page ${page}: ${a.status}`); break; }
      const list = (a.json?.issues ?? []) as any[];
      totals[site.name] = site.cloud ? totals[site.name] + list.length : a.json?.total ?? 0;
      for (const it of list) take(site, it);
      log(`${site.name} page ${page}: ${list.length} issues, ${issues.length} kept so far`);
      if (r.cached === cachedBefore) await pause(1000);
      if (site.cloud) { token = String(a.json?.nextPageToken ?? ''); if (!token || a.json?.isLast) break; } else if (list.length < 100) break;
    }
  }
  const total = Object.values(totals).reduce((x, y) => x + y, 0);
  // at most 3 per Jira project, so one big project does not decide the result
  const perProject = new Map<string, number>();
  const capped = issues.filter((i) => { const n = perProject.get(i.project) ?? 0; if (n >= 3) return false; perProject.set(i.project, n + 1); return true; });
  const leftOut = issues.filter((i) => !capped.includes(i));
  // a seeded shuffle (mulberry32, seed 7) so the S7 sample is the same on every run
  let seed = 7;
  const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const shuffled = leftOut.map((i) => ({ i, k: rand() })).sort((a, b) => a.k - b.k).map((x) => x.i);
  const kept = MODE === 'leftout' ? shuffled.slice(0, SAMPLE) : capped;
  if (MODE === 'leftout') log(`S7: ${leftOut.length} work items left out by the cap; reading a random ${kept.length}`);
  log(`kept ${kept.length} Jira issues in ${perProject.size} projects (of ${issues.length} that name an outside GitHub item and say they wait)`);
  writeJson(join(outDir, `${PREFIX}-sample.json`), { readAt: NOW.toISOString(), jql: JQL, total, named: issues.length, leftOut: leftOut.length, kept: kept.map((i) => ({ key: i.key, links: i.links.slice(0, MAX_UPSTREAM) })) });

  const routes = new Map<string, Route | { error: string }>();
  for (const i of kept) {
    for (const link of i.links.slice(0, MAX_UPSTREAM)) {
      const t = parseLink(link);
      if (!t) continue;
      const k = targetKey(t);
      if (routes.has(k)) continue;
      try { routes.set(k, await resolve(r, t, { now: NOW, maxCompares: 10, maxReleasePages: 5 })); } catch (e) { routes.set(k, { error: (e as Error).message.slice(0, 160) }); }
    }
  }

  const rows = kept.map((i) => {
    const ok = i.links.slice(0, MAX_UPSTREAM).map((l) => { const t = parseLink(l); const rt = t ? routes.get(targetKey(t)) : undefined; return rt && !('error' in rt) ? { link: l, route: rt } : null; }).filter(Boolean) as { link: string; route: Route }[];
    // installable only when every named fix that was read is out; the day is the last of them (as in S1)
    const outs = ok.map((x) => x.route.registry?.at ?? x.route.released?.at ?? null);
    const at = ok.length && outs.every(Boolean) ? ((outs as string[]).sort().at(-1) ?? null) : null;
    const created = new Date(i.created).toISOString();
    const resolved = i.resolved ? new Date(i.resolved).toISOString() : null;
    const whileOpen = !!at && at > created && (!resolved || at < resolved);
    const after = whileOpen ? i.comments.map((c) => new Date(c.at).toISOString()).filter((c) => c > at!).sort() : [];
    const firstAct = whileOpen ? ([after[0], resolved].filter(Boolean).sort()[0] ?? null) : null;
    return {
      jira: i.url, project: i.project, summary: i.summary, status: i.status, statusGroup: i.statusGroup, created, resolved,
      upstream: ok.map((x) => x.link).join(' '), stops: ok.map((x) => x.route.end ?? x.route.stop).join(' '),
      installableAt: at, arrivedWhileOpen: whileOpen, firstActAfter: firstAct,
      firstActWas: firstAct ? (firstAct === resolved && after[0] !== firstAct ? 'resolved' : 'comment') : whileOpen ? 'none yet' : '',
      lagDays: whileOpen ? days(at!, firstAct ?? NOW) : null, stillWaiting: whileOpen && !firstAct, commentsCut: i.commentsCut,
    };
  });
  const routed = rows.filter((x) => x.upstream);
  const arr = rows.filter((x) => x.arrivedWhileOpen);
  const acted = arr.filter((x) => x.firstActAfter).map((x) => x.lagDays!);
  const silent = arr.filter((x) => x.stillWaiting);
  const all = arr.map((x) => x.lagDays!);
  const summary = {
    readAt: NOW.toISOString(), mode: MODE, leftOutByTheCap: leftOut.length, sites: SITES.map((x) => x.url), jql: JQL, searchTotal: total, searchedBySite: totals, bySite: Object.fromEntries(SITES.map((x) => [x.name, arr.filter((y) => y.project.startsWith(`${x.name}:`)).length]).filter(([, n]) => n)), keptBySite: Object.fromEntries(SITES.map((x) => [x.name, kept.filter((y) => y.project.startsWith(`${x.name}:`)).length])), nameOutsideItemAndWait: issues.length, kept: kept.length, projects: perProject.size,
    withARoute: routed.length, upstreamItems: routes.size, upstreamNotRead: [...routes.values()].filter((x) => 'error' in x).length,
    fixArrivedWhileOpen: arr.length, share: pct(arr.length, routed.length),
    actedAfter: { count: acted.length, median: quantile(acted, 0.5), q3: quantile(acted, 0.75), over7: acted.filter((d) => d > 7).length, over30: acted.filter((d) => d > 30).length },
    stillOpenNoActionSince: { count: silent.length, median: quantile(silent.map((x) => x.lagDays!), 0.5), over30: silent.filter((x) => x.lagDays! > 30).length },
    workItemDaysAfterArrival: Math.round(all.reduce((a, b) => a + b, 0)),
    commentsCut: rows.filter((x) => x.commentsCut).length,
    reads: r.reads, fromCache: r.cached,
  };
  writeJson(join(outDir, `${PREFIX}-cases.json`), { readAt: NOW.toISOString(), rows });
  writeFileSync(join(outDir, `${PREFIX}-cases.csv`), csv(rows as unknown as Record<string, unknown>[]));
  writeJson(join(outDir, `${PREFIX}-summary.json`), summary);
  log(`DONE ${JSON.stringify(summary)}`);
}
main().catch((e) => { log(`FAILED ${(e as Error).stack}`); process.exit(1); });
