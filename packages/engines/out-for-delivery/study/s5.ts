// Study S5, "Was 'wait or work around' right?": a backtest of the app's own advice on the waiting issues of S3 (closed)
// and S1 (open). For each waiting issue and each upstream item it names, go back to the day the waiting issue was
// opened (the day the team started to wait), put the upstream item back at the stop it had reached that day, read the
// project's history as it stood that day (releases published before it; issues old enough that their next 30 days
// had passed by it), and ask the app's own adviceOf() for its verdict. Then look at what happened in the 30 days after:
//   Wait         right when a release holding the fix came within 30 days
//   Work around  right when no fix came within 30 days
//   Not sure     no claim; the share fixed within 30 days is shown beside the other two
// Nothing after that day is used to make the verdict. Read only.
//   npx esbuild study/s5.ts --bundle --platform=node --format=esm --outfile=<scratch>/s5.mjs && node <scratch>/s5.mjs <cacheDir> <outDir>
// Held out for "Work around" (third argument S4): the same backtest on the Jira work items of study S4, which played no
// part in setting any rule. Each Jira work item's creation day is the day the wait began. Files S5-S4-heldout-*.
//   node <scratch>/s5.mjs <cacheDir> <outDir> S4
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolve, parseLink, targetKey, adviceOf, releaseRhythm, waitOdds, oddsSearch, routeAsOf, type Route } from '../src/index';
import { reader, quantile, pct, writeJson, csv } from './common';

const [cacheDir, outDir, mode] = process.argv.slice(2);
const HELD_OUT = mode === 'S4';
const PREFIX = HELD_OUT ? 'S5-S4-heldout' : 'S5';
const NOW = new Date();
const DAY = 864e5;
const WINDOW = 30;
const MAX_UPSTREAM = 3;
const logFile = join(outDir, HELD_OUT ? 's5-s4-heldout-run.log' : 's5-run.log');
const log = (s: string) => { const line = `${new Date().toISOString()} ${s}`; console.log(line); appendFileSync(logFile, `${line}\n`); };

interface Case { study: 'S3' | 'S1' | 'S4'; waiting: string; startedAt: string; upstream: string }

async function main() {
  const r = reader(cacheDir, log);
  const studies = join(outDir);
  const cases: Case[] = [];
  if (HELD_OUT) {
    const j = JSON.parse(readFileSync(join(studies, 'S4-cases.json'), 'utf8'));
    const rows = (Array.isArray(j) ? j : j.rows) as any[];
    for (const w of rows) for (const u of String(w.upstream ?? '').split(' ').filter(Boolean).slice(0, MAX_UPSTREAM)) cases.push({ study: 'S4', waiting: w.jira, startedAt: w.created, upstream: u });
  } else for (const [study, file] of [['S3', 'S3-cases.json'], ['S1', 'S1-cases.json']] as const) {
    const rows = JSON.parse(readFileSync(join(studies, file), 'utf8')).rows as any[];
    for (const w of rows) for (const u of String(w.upstream ?? '').split(' ').filter(Boolean).slice(0, MAX_UPSTREAM)) cases.push({ study, waiting: w.waiting, startedAt: w.createdAt, upstream: u });
  }
  log(`cases: ${cases.length} pairs of a waiting issue and an upstream item`);

  const routes = new Map<string, Route | null>();
  const out: Record<string, unknown>[] = [];
  let done = 0;
  for (const c of cases) {
    if (++done % 100 === 0) log(`backtest: ${done} of ${cases.length}, reads ${r.reads}, from cache ${r.cached}`);
    const t = new Date(c.startedAt);
    const base = { study: c.study, waiting: c.waiting, startedAt: c.startedAt, upstream: c.upstream };
    if (NOW.getTime() - t.getTime() < WINDOW * DAY) { out.push({ ...base, skip: 'started under 30 days ago: the outcome is not seen yet' }); continue; }
    const target = parseLink(c.upstream);
    if (!target || target.host !== 'github') { out.push({ ...base, skip: 'not a GitHub item' }); continue; }
    const k = targetKey(target);
    if (!routes.has(k)) {
      try { routes.set(k, await resolve(r, target, { now: NOW, maxCompares: 10, maxReleasePages: 5 })); } catch { routes.set(k, null); }
    }
    const route = routes.get(k);
    if (!route) { out.push({ ...base, skip: 'upstream item not read' }); continue; }
    if (route.reopened) { out.push({ ...base, skip: 'reopened: its stops on that day cannot be told' }); continue; }
    const then = routeAsOf(route, t);
    if (!then) { out.push({ ...base, skip: 'upstream item reported after the wait began' }); continue; }
    if (then.stop === 'released' || then.stop === 'registry') { out.push({ ...base, stopThen: then.stop, skip: 'already out on that day: no prediction' }); continue; }
    if (then.kind !== 'issue' && then.kind !== 'pull') { out.push({ ...base, skip: `a ${then.kind}` }); continue; }

    // the project's history as it stood on day t
    const { owner, repo } = route.target as { owner: string; repo: string };
    let rhythm = null;
    let odds = null;
    if (then.stop === 'fixed') {
      // the app reads the newest page; on a past day the newest 100 may all be later, so read back until 30 release
      // days before that day are in hand (at most 10 pages), as the app would have seen them that day
      const list: any[] = [];
      let ok = false;
      for (let page = 1; page <= 10; page++) {
        const a = await r.get(`https://api.github.com/repos/${owner}/${repo}/releases?per_page=100&page=${page}`);
        if (a.status !== 200 || !Array.isArray(a.json)) break;
        ok = true;
        list.push(...(a.json as any[]));
        const before = new Set(list.filter((x) => x.published_at && Date.parse(x.published_at) <= t.getTime()).map((x) => String(x.published_at).slice(0, 10)));
        if ((a.json as any[]).length < 100 || before.size >= 31) break;
      }
      if (ok) rhythm = releaseRhythm(list.filter((x) => !x.draft && !x.prerelease && x.published_at && Date.parse(x.published_at) <= t.getTime()).map((x) => String(x.published_at)), t);
    } else {
      const s = oddsSearch(owner, repo, then.reportedAt!, t);
      const sample: any[] = [];
      for (let page = 1; page <= 3; page++) {
        const a = await r.get(s.url(page));
        if (a.status !== 200) break;
        const items = (a.json?.items ?? []) as any[];
        sample.push(...items);
        if (items.length < 100) break;
      }
      odds = waitOdds(sample, s.age, t);
    }
    const advice = adviceOf(then, { rhythm, odds, now: t });
    if (!advice) { out.push({ ...base, stopThen: then.stop, skip: 'no verdict' }); continue; }

    const within = (iso: string | null | undefined) => !!iso && Date.parse(iso) > t.getTime() && Date.parse(iso) <= t.getTime() + WINDOW * DAY;
    const installableAt = route.registry?.at ?? route.released?.at ?? null;
    const fixedLater = route.fixed && Date.parse(route.fixed.at) > t.getTime() ? route.fixed.at : null;
    const fixIn30 = within(fixedLater);
    const outIn30 = within(installableAt);
    const right = advice.verdict === 'Wait' ? outIn30 : advice.verdict === 'Work around' ? !fixIn30 : null;
    const dueDays = rhythm && !rhythm.tooFew ? Math.max(0, rhythm.medianDays - rhythm.lastDaysAgo) : null;
    const tookDays = installableAt ? Math.round((Date.parse(installableAt) - t.getTime()) / DAY * 10) / 10 : null;
    out.push({
      ...base, stopThen: then.stop, verdict: advice.verdict, why: advice.why.join(' '),
      fixedAt: route.fixed?.at ?? null, installableAt, endNow: route.end ?? route.stop,
      fixIn30, outIn30, right, dueDays, tookDays,
      medianDays: rhythm && !rhythm.tooFew ? rhythm.medianDays : null,
      ageDays: then.stop === 'reported' && then.reportedAt ? Math.floor((t.getTime() - Date.parse(then.reportedAt)) / DAY) : null,
      oddsKnown: odds ? !odds.tooFew : null,
    });
  }

  const judged = out.filter((x) => x.verdict);
  const by = (v: string) => judged.filter((x) => x.verdict === v);
  const wait = by('Wait');
  const work = by('Work around');
  const unsure = by('Not sure');
  const waitErr = wait.filter((x) => x.dueDays !== null && x.tookDays !== null).map((x) => Math.abs((x.tookDays as number) - (x.dueDays as number)));
  const split = (rows: Record<string, unknown>[]) => (HELD_OUT ? { S4: rows.length } : { S3: rows.filter((x) => x.study === 'S3').length, S1: rows.filter((x) => x.study === 'S1').length });
  const summary = {
    readAt: NOW.toISOString(), windowDays: WINDOW,
    pairs: cases.length, judged: judged.length, skipped: Object.fromEntries([...new Set(out.filter((x) => x.skip).map((x) => String(x.skip)))].map((s) => [s, out.filter((x) => x.skip === s).length])),
    wait: { count: wait.length, by: split(wait), right: wait.filter((x) => x.right).length, share: pct(wait.filter((x) => x.right).length, wait.length), dueVsActualMedianDaysOff: quantile(waitErr, 0.5), withDue: waitErr.length },
    workAround: { count: work.length, by: split(work), right: work.filter((x) => x.right).length, share: pct(work.filter((x) => x.right).length, work.length) },
    notSure: { count: unsure.length, by: split(unsure), fixedIn30: unsure.filter((x) => x.fixIn30).length, share: pct(unsure.filter((x) => x.fixIn30).length, unsure.length) },
    // "Not sure" on a fix that waits for a release (rule 26): how often a release came within 30 days anyway
    notSureOnAFix: { count: unsure.filter((x) => x.stopThen === 'fixed').length, outIn30: unsure.filter((x) => x.stopThen === 'fixed' && x.outIn30).length, share: pct(unsure.filter((x) => x.stopThen === 'fixed' && x.outIn30).length, unsure.filter((x) => x.stopThen === 'fixed').length) },
    notSureOnAnOpenIssue: { count: unsure.filter((x) => x.stopThen === 'reported').length, fixedIn30: unsure.filter((x) => x.stopThen === 'reported' && x.fixIn30).length, share: pct(unsure.filter((x) => x.stopThen === 'reported' && x.fixIn30).length, unsure.filter((x) => x.stopThen === 'reported').length) },
    // rule 30: every fix with a known rhythm, under each limit on the usual gap; the app uses 10 days, the best share here
    gapLimits: Object.fromEntries([7, 10, 14, 21, 30, 45].map((k) => { const rows = judged.filter((x) => x.stopThen === 'fixed' && x.medianDays !== null && (x.medianDays as number) <= k); return [String(k), { count: rows.length, outIn30: rows.filter((x) => x.outIn30).length, share: pct(rows.filter((x) => x.outIn30).length, rows.length) }]; })),
    // rule 31: is "Work around" more than the age of the issue? Compare it with "Not sure" (project odds known) at the same age
    workAroundByAge: Object.fromEntries([['new, open 30 days or less', (a: number) => a <= 30], ['old, open over 30 days', (a: number) => a > 30]].map(([k, f]) => {
      const at = judged.filter((x) => x.stopThen === 'reported' && x.ageDays !== null && (f as (a: number) => boolean)(x.ageDays as number));
      const fx = (rows: Record<string, unknown>[]) => ({ count: rows.length, fixedIn30: rows.filter((x) => x.fixIn30).length, share: pct(rows.filter((x) => x.fixIn30).length, rows.length) });
      return [k as string, { workAround: fx(at.filter((x) => x.verdict === 'Work around')), notSureOddsKnown: fx(at.filter((x) => x.verdict === 'Not sure' && x.oddsKnown)), everyOpenIssue: fx(at) }];
    })),
    lookFirst: by('Look first').length,
    reads: r.reads, fromCache: r.cached,
  };
  writeJson(join(outDir, `${PREFIX}-cases.json`), { readAt: NOW.toISOString(), rows: out });
  const cols = ['study', 'waiting', 'startedAt', 'upstream', 'skip', 'stopThen', 'verdict', 'why', 'fixedAt', 'installableAt', 'endNow', 'fixIn30', 'outIn30', 'right', 'dueDays', 'tookDays', 'medianDays', 'ageDays'];
  writeFileSync(join(outDir, `${PREFIX}-cases.csv`), csv(out.map((x) => Object.fromEntries(cols.map((c) => [c, x[c] ?? ''])))));
  writeJson(join(outDir, `${PREFIX}-summary.json`), summary);
  log(`DONE ${JSON.stringify(summary)}`);
}
main().catch((e) => { log(`FAILED ${(e as Error).stack}`); process.exit(1); });
