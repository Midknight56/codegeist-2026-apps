// Study S3, "How long after the fix could be installed did the waiting team act?": CLOSED GitHub issues labelled as
// waiting on another project, closed in the twelve months to the read day. For each, the upstream issues and pull
// requests it names, the route of each found by the app's own engine, and then, on the waiting issue, the first human
// comment or the close that came after the fix could be installed. That gap is the time a wake could have saved.
// Active projects only, at most 3 issues per project, then a seeded shuffle picks the issues to route. Read only.
//   npx esbuild study/s3.ts --bundle --platform=node --format=esm --outfile=<scratch>/s3.mjs && node <scratch>/s3.mjs <cacheDir> <outDir> [max]
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolve, parseLink, targetKey, type Route } from '../src/index';
import { reader, quantile, days, pct, writeJson, csv } from './common';

const [cacheDir, outDir, maxArg] = process.argv.slice(2);
const MAX = Number(maxArg || 600);
const NOW = new Date();
const YEAR = 365 * 864e5;
const PER_PROJECT = 3;
const MAX_UPSTREAM = 3;
const SINCE = new Date(NOW.getTime() - YEAR).toISOString().slice(0, 10);
const logFile = join(outDir, 's3-run.log');
const log = (s: string) => { const line = `${new Date().toISOString()} ${s}`; console.log(line); appendFileSync(logFile, `${line}\n`); };

// the same labels as S1, so the two studies describe the same kind of issue (S1 open, S3 closed)
const LABELS = ['upstream', 'upstream issue', 'upstream bug', 'blocked-upstream', 'blocked upstream', 'waiting for upstream', 'waiting-for-upstream', 'upstream-bug', 'status: upstream', 'blocked: upstream', 'status: blocked upstream', 'needs upstream fix', 'upstream-issue', 'blocked-by-upstream'];
const ORDERS = ['', '&sort=created&order=desc', '&sort=updated&order=desc'];

const URL_RE = /https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/(issues|pull)\/(\d+)/g;
const SHORT_RE = /(?<![\w/.-])([A-Za-z0-9][\w.-]*)\/([\w.-]+)#(\d+)\b/g;
function upstreamLinks(text: string, own: string): string[] {
  const out: string[] = [];
  const add = (o: string, r: string, kind: string, n: string) => {
    if (`${o}/${r}`.toLowerCase() === own.toLowerCase()) return;
    const url = `https://github.com/${o}/${r}/${kind}/${n}`;
    if (!out.some((x) => x.toLowerCase() === url.toLowerCase())) out.push(url);
  };
  for (const m of text.matchAll(URL_RE)) add(m[1], m[2], m[3], m[4]);
  for (const m of text.matchAll(SHORT_RE)) add(m[1], m[2], 'issues', m[3]);
  return out;
}

/** a seeded shuffle, so the pick can be run again and gives the same issues */
function shuffle<T>(xs: T[], seed = 20261209): T[] {
  const a = [...xs];
  let s = seed;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 48271) % 2147483647;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

interface Waiting { url: string; repo: string; title: string; createdAt: string; closedAt: string; comments: number; body: string; links: string[]; human: { at: string; who: string }[] | null; commentsCut: boolean }

async function main() {
  const r = reader(cacheDir, log);
  const seen = new Map<string, Waiting>();
  const pull = async (q: string, order: string) => {
    for (let page = 1; page <= 10; page++) {
      const a = await r.raw(`https://api.github.com/search/issues?q=${encodeURIComponent(q)}&per_page=100&page=${page}${order}`);
      const items = (a.json?.items ?? []) as any[];
      for (const it of items) {
        if (it.pull_request || seen.has(it.html_url) || !it.closed_at) continue;
        if (it.state_reason && it.state_reason !== 'completed') continue; // closed as not planned or a duplicate: nothing was waited out
        const repo = String(it.repository_url ?? '').replace('https://api.github.com/repos/', '');
        seen.set(it.html_url, { url: it.html_url, repo, title: String(it.title ?? '').slice(0, 160), createdAt: it.created_at, closedAt: it.closed_at, comments: Number(it.comments ?? 0), body: String(it.body ?? ''), links: [], human: null, commentsCut: false });
      }
      if (items.length < 100) break;
    }
  };
  for (const l of LABELS.slice(1)) await pull(`is:issue is:closed reason:completed label:"${l}" closed:>${SINCE}`, '');
  for (const o of ORDERS) await pull(`is:issue is:closed reason:completed label:upstream closed:>${SINCE}`, o);
  log(`searched: ${seen.size} closed waiting issues, closed after ${SINCE}`);

  const readComments = async (w: Waiting) => {
    if (w.human) return '';
    w.human = [];
    if (!w.comments) return '';
    const [owner, repo] = w.repo.split('/');
    const n = w.url.split('/').pop();
    const a = await r.raw(`https://api.github.com/repos/${owner}/${repo}/issues/${n}/comments?per_page=100`);
    const list = (Array.isArray(a.json) ? a.json : []) as any[];
    w.commentsCut = w.comments > 100;
    w.human = list.filter((c) => c?.user?.type !== 'Bot' && !/\[bot\]$/.test(String(c?.user?.login ?? ''))).map((c) => ({ at: String(c.created_at), who: String(c?.user?.login ?? '') }));
    return list.map((c) => String(c.body ?? '')).join('\n');
  };

  // links in the first post first; the comments only when the first post names none
  const all = shuffle([...seen.values()]);
  const kept: Waiting[] = [];
  const perProject = new Map<string, number>();
  const active = new Map<string, boolean>();
  let looked = 0;
  for (const w of all) {
    if (kept.length >= MAX) break;
    if ((perProject.get(w.repo) ?? 0) >= PER_PROJECT) continue;
    looked++;
    w.links = upstreamLinks(w.body, w.repo);
    if (!w.links.length && w.comments) w.links = upstreamLinks(await readComments(w), w.repo);
    if (!w.links.length) continue;
    if (!active.has(w.repo)) {
      const a = await r.raw(`https://api.github.com/repos/${w.repo}`);
      active.set(w.repo, a.status === 200 && !a.json?.archived && Date.now() - Date.parse(a.json?.pushed_at ?? 0) < YEAR);
    }
    if (!active.get(w.repo)) continue;
    perProject.set(w.repo, (perProject.get(w.repo) ?? 0) + 1);
    kept.push(w);
    if (looked % 200 === 0) log(`picked ${kept.length} after looking at ${looked}, reads ${r.reads}`);
  }
  log(`kept: ${kept.length} issues in ${perProject.size} active projects (looked at ${looked} of ${all.length} in shuffled order)`);
  writeJson(join(outDir, 'S3-sample.json'), { readAt: NOW.toISOString(), since: SINCE, searched: seen.size, looked, kept: kept.map((w) => ({ url: w.url, links: w.links.slice(0, MAX_UPSTREAM) })) });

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
    if (++done % 50 === 0) log(`routes: ${done} of ${kept.length}, ${routes.size} upstream items, reads ${r.reads}`);
  }

  const rows = kept.map((w) => {
    const ok = w.links.slice(0, MAX_UPSTREAM).map((l) => { const t = parseLink(l); const rt = t ? routes.get(targetKey(t)) : undefined; return rt && !('error' in rt) ? { link: l, route: rt } : null; }).filter(Boolean) as { link: string; route: Route }[];
    // the fix could be installed: on the registry, or released when no registry stop applies
    const installable = ok.map((i) => i.route.registry?.at ?? i.route.released?.at ?? null).filter(Boolean).sort() as string[];
    const at = installable[0] ?? null;
    const arrivedWhileWaiting = !!at && at > w.createdAt && at < w.closedAt;
    const after = arrivedWhileWaiting ? (w.human ?? []).filter((c) => c.at > at!).map((c) => c.at).sort() : [];
    const firstAct = arrivedWhileWaiting ? [after[0] ?? null, w.closedAt].filter(Boolean).sort()[0]! : null;
    return {
      waiting: w.url, project: w.repo, title: w.title, createdAt: w.createdAt, closedAt: w.closedAt,
      upstream: ok.map((i) => i.link).join(' '), stops: ok.map((i) => i.route.end ?? i.route.stop).join(' '),
      installableAt: at, how: ok.find((i) => (i.route.registry?.at ?? i.route.released?.at) === at)?.route.registry ? 'registry' : at ? 'release' : '',
      arrivedWhileWaiting, firstActAfter: firstAct, firstActWas: firstAct ? (firstAct === w.closedAt && !after.length ? 'close' : after[0] === firstAct ? 'comment' : 'close') : '',
      lagDays: firstAct ? days(at!, firstAct) : null, closeLagDays: arrivedWhileWaiting ? days(at!, w.closedAt) : null,
      commentsCut: w.commentsCut,
    };
  });
  const routed = rows.filter((x) => x.upstream);
  const arrived = rows.filter((x) => x.arrivedWhileWaiting);
  const lag = arrived.map((x) => x.lagDays!).filter((d) => d !== null);
  const closeLag = arrived.map((x) => x.closeLagDays!).filter((d) => d !== null);
  const summary = {
    readAt: NOW.toISOString(), closedSince: SINCE, searched: seen.size, lookedAt: looked, kept: kept.length, projects: perProject.size,
    withARoute: routed.length, upstreamItems: routes.size, upstreamNotRead: [...routes.values()].filter((x) => 'error' in x).length,
    fixArrivedWhileWaiting: arrived.length, share: pct(arrived.length, routed.length),
    firstActionAfterArrival: { median: quantile(lag, 0.5), q1: quantile(lag, 0.25), q3: quantile(lag, 0.75), over1: lag.filter((d) => d > 1).length, over7: lag.filter((d) => d > 7).length, over30: lag.filter((d) => d > 30).length, total: Math.round(lag.reduce((a, b) => a + b, 0)) },
    closeAfterArrival: { median: quantile(closeLag, 0.5), q3: quantile(closeLag, 0.75), over30: closeLag.filter((d) => d > 30).length },
    firstActWas: { comment: arrived.filter((x) => x.firstActWas === 'comment').length, close: arrived.filter((x) => x.firstActWas === 'close').length },
    viaRegistry: arrived.filter((x) => x.how === 'registry').length, viaRelease: arrived.filter((x) => x.how === 'release').length,
    commentsCut: rows.filter((x) => x.commentsCut).length,
    reads: r.reads, fromCache: r.cached,
  };
  writeJson(join(outDir, 'S3-cases.json'), { readAt: NOW.toISOString(), rows });
  writeFileSync(join(outDir, 'S3-cases.csv'), csv(rows as unknown as Record<string, unknown>[]));
  writeJson(join(outDir, 'S3-summary.json'), summary);
  log(`DONE ${JSON.stringify(summary)}`);
}
main().catch((e) => { log(`FAILED ${(e as Error).stack}`); process.exit(1); });
