// Study S1, "Dead wait": open GitHub issues labelled as waiting on another project. For each, the upstream issues and
// pull requests it names (first post and comments), the route of each found by the app's own engine, and whether the
// waiting issue was touched after the fix arrived. Active projects only, at most 3 issues per project. Read only.
//   npx esbuild study/s1.ts --bundle --platform=node --format=esm --outfile=<scratch>/s1.mjs && node <scratch>/s1.mjs <cacheDir> <outDir>
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolve, parseLink, targetKey, deadWaitDays, STOPS, type Route } from '../src/index';
import { reader, quantile, days, pct, writeJson, csv } from './common';

const [cacheDir, outDir] = process.argv.slice(2);
const NOW = new Date();
const YEAR = 365 * 864e5;
const PER_PROJECT = 3;
const MAX_UPSTREAM = 3;
const logFile = join(outDir, 's1-run.log');
const log = (s: string) => { const line = `${new Date().toISOString()} ${s}`; console.log(line); appendFileSync(logFile, `${line}\n`); };

const LABELS = ['upstream issue', 'upstream bug', 'blocked-upstream', 'blocked upstream', 'waiting for upstream', 'waiting-for-upstream', 'upstream-bug', 'status: upstream', 'blocked: upstream', 'status: blocked upstream', 'needs upstream fix', 'upstream-issue', 'blocked-by-upstream'];
// the plain "upstream" label has over 15,000 open issues; the search gives at most 1,000 per order, so three orders
const ORDERS = ['', '&sort=created&order=desc', '&sort=updated&order=desc'];

const URL_RE = /https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/(issues|pull)\/(\d+)/g;
const SHORT_RE = /(?<![\w/.-])([A-Za-z0-9][\w.-]*)\/([\w.-]+)#(\d+)\b/g;
function upstreamLinks(text: string, own: string): string[] {
  const out: string[] = [];
  const add = (o: string, r: string, kind: string, n: string) => {
    const full = `${o}/${r}`.toLowerCase();
    if (full === own.toLowerCase()) return;
    const url = `https://github.com/${o}/${r}/${kind}/${n}`;
    if (!out.some((x) => x.toLowerCase() === url.toLowerCase())) out.push(url);
  };
  for (const m of text.matchAll(URL_RE)) add(m[1], m[2], m[3], m[4]);
  for (const m of text.matchAll(SHORT_RE)) add(m[1], m[2], 'issues', m[3]);
  return out;
}

interface Waiting { url: string; repo: string; title: string; createdAt: string; comments: number; body: string; links: string[]; commentDates: string[] | null }

async function main() {
  const r = reader(cacheDir, log);
  // 1. the waiting issues
  const seen = new Map<string, Waiting>();
  const queries: string[] = [...LABELS.map((l) => `is:issue is:open label:"${l}"`)];
  const pull = async (q: string, order: string) => {
    for (let page = 1; page <= 10; page++) {
      const a = await r.raw(`https://api.github.com/search/issues?q=${encodeURIComponent(q)}&per_page=100&page=${page}${order}`);
      const items = (a.json?.items ?? []) as any[];
      for (const it of items) {
        if (it.pull_request || seen.has(it.html_url)) continue;
        const repo = String(it.repository_url ?? '').replace('https://api.github.com/repos/', '');
        seen.set(it.html_url, { url: it.html_url, repo, title: String(it.title ?? '').slice(0, 160), createdAt: it.created_at, comments: Number(it.comments ?? 0), body: String(it.body ?? ''), links: [], commentDates: null });
      }
      if (items.length < 100) break;
    }
  };
  for (const q of queries) await pull(q, '');
  for (const o of ORDERS) await pull('is:issue is:open label:upstream', o);
  log(`searched: ${seen.size} open waiting issues`);

  // 2. upstream links in the first post, then in the comments
  const readComments = async (w: Waiting) => {
    if (w.commentDates || !w.comments) { w.commentDates ??= []; return ''; }
    const [owner, repo] = w.repo.split('/');
    const n = w.url.split('/').pop();
    const a = await r.raw(`https://api.github.com/repos/${owner}/${repo}/issues/${n}/comments?per_page=100`);
    const list = (Array.isArray(a.json) ? a.json : []) as any[];
    w.commentDates = list.filter((c) => c?.user?.type !== 'Bot').map((c) => String(c.created_at));
    return list.map((c) => String(c.body ?? '')).join('\n');
  };
  let n = 0;
  for (const w of seen.values()) {
    w.links = upstreamLinks(w.body, w.repo);
    if (!w.links.length && w.comments) w.links = upstreamLinks(await readComments(w), w.repo);
    if (++n % 250 === 0) log(`links: ${n} of ${seen.size} read, reads ${r.reads}`);
  }
  const named = [...seen.values()].filter((w) => w.links.length);
  log(`naming another project's issue or pull request: ${named.length}`);

  // 3. active projects only, at most 3 issues per project
  const active = new Map<string, boolean>();
  const kept: Waiting[] = [];
  const perProject = new Map<string, number>();
  for (const w of named) {
    if (!active.has(w.repo)) {
      const a = await r.raw(`https://api.github.com/repos/${w.repo}`);
      active.set(w.repo, a.status === 200 && !a.json?.archived && Date.now() - Date.parse(a.json?.pushed_at ?? 0) < YEAR);
    }
    if (!active.get(w.repo)) continue;
    const c = perProject.get(w.repo) ?? 0;
    if (c >= PER_PROJECT) continue;
    perProject.set(w.repo, c + 1);
    kept.push(w);
  }
  log(`kept: ${kept.length} issues in ${perProject.size} active projects`);
  writeJson(join(outDir, 'S1-sample.json'), { readAt: NOW.toISOString(), searched: seen.size, named: named.length, kept: kept.map((w) => ({ url: w.url, links: w.links.slice(0, MAX_UPSTREAM) })) });

  // 4. the route of each upstream item, by the engine
  const routes = new Map<string, Route | { error: string }>();
  let done = 0;
  for (const w of kept) {
    await readComments(w);
    for (const link of w.links.slice(0, MAX_UPSTREAM)) {
      const t = parseLink(link);
      if (!t) continue;
      const k = targetKey(t);
      if (routes.has(k)) continue;
      try { routes.set(k, await resolve(r, t, { now: NOW, maxCompares: 10, maxReleasePages: 5 })); } catch (e) { routes.set(k, { error: (e as Error).message.slice(0, 160) }); }
    }
    if (++done % 50 === 0) log(`routes: ${done} of ${kept.length} waiting issues, ${routes.size} upstream items, reads ${r.reads}`);
  }

  // 5. per waiting issue
  const rows = kept.map((w) => {
    const items = w.links.slice(0, MAX_UPSTREAM).map((l) => { const t = parseLink(l); return t ? { link: l, route: routes.get(targetKey(t)) } : null; }).filter(Boolean) as { link: string; route: Route | { error: string } | undefined }[];
    const ok = items.filter((i) => i.route && !('error' in i.route)) as { link: string; route: Route }[];
    const fixed = ok.filter((i) => STOPS.indexOf(i.route.stop) >= 1);
    const firstFix = fixed.map((i) => i.route.fixed!.at).sort()[0] ?? null;
    const arrivals = ok.map((i) => i.route.registry?.at ?? i.route.released?.at ?? null).filter(Boolean) as string[];
    const arrivedAt = arrivals.sort()[0] ?? null;
    const touches = [w.createdAt, ...(w.commentDates ?? [])].sort();
    const lastTouch = touches[touches.length - 1];
    return {
      waiting: w.url, project: w.repo, title: w.title, createdAt: w.createdAt, lastHumanTouch: lastTouch,
      upstream: ok.map((i) => i.link).join(' '), upstreamNotRead: items.length - ok.length,
      otherOwner: ok.some((i) => i.route.target.host === 'github' && i.route.target.owner.toLowerCase() !== w.repo.split('/')[0].toLowerCase()),
      stops: ok.map((i) => i.route.end ?? i.route.stop).join(' '),
      anyFixed: fixed.length > 0, allFixed: ok.length > 0 && fixed.length === ok.length, anyWontfix: ok.some((i) => i.route.end === 'wontfix'),
      anyUntraced: ok.some((i) => i.route.end === 'untraced'), allOpen: ok.length > 0 && ok.every((i) => i.route.stop === 'reported' && !i.route.end),
      firstFixAt: firstFix, daysSinceFix: firstFix ? days(firstFix, NOW) : null,
      anyReleased: ok.some((i) => !!i.route.released), anyOnRegistry: ok.some((i) => !!i.route.registry),
      releases: ok.map((i) => i.route.released ? `${i.route.released.tag} ${i.route.released.at.slice(0, 10)}` : '').filter(Boolean).join(' '),
      arrivedAt, touchedSinceFix: firstFix ? lastTouch > firstFix : null,
      deadWaitDays: arrivedAt ? deadWaitDays(arrivedAt, touches, NOW) : null,
    };
  });
  const withRoute = rows.filter((x) => x.upstream);
  const fixedRows = withRoute.filter((x) => x.anyFixed);
  const since = fixedRows.map((x) => x.daysSinceFix!).filter((d) => d !== null);
  const dead = withRoute.map((x) => x.deadWaitDays).filter((d): d is number => d !== null);
  const summary = {
    readAt: NOW.toISOString(), searched: seen.size, namingUpstream: named.length, kept: kept.length, projects: perProject.size,
    withARoute: withRoute.length, upstreamItems: routes.size, upstreamNotRead: [...routes.values()].filter((x) => 'error' in x).length,
    anyFixed: fixedRows.length, allFixed: withRoute.filter((x) => x.allFixed).length, anyWontfix: withRoute.filter((x) => x.anyWontfix).length,
    anyUntraced: withRoute.filter((x) => x.anyUntraced).length, allOpen: withRoute.filter((x) => x.allOpen).length,
    daysSinceFix: { median: quantile(since, 0.5), q1: quantile(since, 0.25), q3: quantile(since, 0.75), over30: since.filter((d) => d > 30).length, over180: since.filter((d) => d > 180).length, over365: since.filter((d) => d > 365).length },
    anyReleased: withRoute.filter((x) => x.anyReleased).length, anyOnRegistry: withRoute.filter((x) => x.anyOnRegistry).length,
    arrived: dead.length, notTouchedSinceFix: fixedRows.filter((x) => x.touchedSinceFix === false).length,
    deadWait: { total: Math.round(dead.reduce((a, b) => a + b, 0)), median: quantile(dead, 0.5), q3: quantile(dead, 0.75) },
    otherOwnerOfFixed: fixedRows.filter((x) => x.otherOwner).length,
    share: { anyFixed: pct(fixedRows.length, withRoute.length), anyReleased: pct(withRoute.filter((x) => x.anyReleased).length, withRoute.length) },
    reads: r.reads, fromCache: r.cached,
  };
  writeJson(join(outDir, 'S1-cases.json'), { readAt: NOW.toISOString(), rows });
  writeFileSync(join(outDir, 'S1-cases.csv'), csv(rows as unknown as Record<string, unknown>[]));
  writeJson(join(outDir, 'S1-summary.json'), summary);
  log(`DONE ${JSON.stringify(summary)}`);
}
main().catch((e) => { log(`FAILED ${(e as Error).stack}`); process.exit(1); });
