// Study S5, held out: rule 26 (say "Wait" only with a known release rhythm) and rule 30 (and only when the project
// releases about every 10 days or more often) were set on the S5 cases from S1 and S3. This run tests them on cases
// that played no part in setting them: the 280 merged fixes of study S2 (62 other projects, merged 1 May to 30 Sep 2026). For each fix, go back to the
// day it was merged, read the project's releases published before that day, and ask the app's own adviceOf() for a
// verdict on a fix that waits for a release. Then look at the 30 days after: "Wait" is right when a release holding the
// fix came. Nothing after that day is used to make the verdict. Read only.
//   npx esbuild study/s5-heldout.ts --bundle --platform=node --format=esm --outfile=<scratch>/s5h.mjs && node <scratch>/s5h.mjs <cacheDir> <outDir>
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { adviceOf, releaseRhythm, parseLink, type Route } from '../src/index';
import { reader, quantile, pct, writeJson, csv } from './common';

const [cacheDir, outDir] = process.argv.slice(2);
const NOW = new Date();
const DAY = 864e5;
const WINDOW = 30;
const logFile = join(outDir, 's5-heldout-run.log');
const log = (s: string) => { const line = `${new Date().toISOString()} ${s}`; console.log(line); appendFileSync(logFile, `${line}\n`); };

async function main() {
  const r = reader(cacheDir, log);
  const fixes = JSON.parse(readFileSync(join(outDir, 'S2-cases.json'), 'utf8')).cases as any[];
  log(`held out: ${fixes.length} merged fixes from S2`);
  const releases = new Map<string, string[] | null>();
  const out: Record<string, unknown>[] = [];
  for (const f of fixes) {
    const base = { project: f.project, link: f.link, mergedAt: f.mergedAt };
    const t = new Date(f.mergedAt);
    if (NOW.getTime() - t.getTime() < WINDOW * DAY) { out.push({ ...base, skip: 'merged under 30 days ago' }); continue; }
    if (f.couldNotRead) { out.push({ ...base, skip: 'its release could not be read in S2' }); continue; }
    if (!releases.has(f.project)) {
      // every published release, newest first, read back far enough for the earliest merge day of the sample
      const list: string[] = [];
      let ok = false;
      for (let page = 1; page <= 10; page++) {
        const a = await r.get(`https://api.github.com/repos/${f.project}/releases?per_page=100&page=${page}`);
        if (a.status !== 200 || !Array.isArray(a.json)) break;
        ok = true;
        for (const x of a.json as any[]) if (!x.draft && !x.prerelease && x.published_at) list.push(String(x.published_at));
        const days = new Set(list.filter((s) => Date.parse(s) <= Date.parse('2026-05-01')).map((s) => s.slice(0, 10)));
        if ((a.json as any[]).length < 100 || days.size >= 31) break;
      }
      releases.set(f.project, ok ? list : null);
    }
    const list = releases.get(f.project);
    if (!list) { out.push({ ...base, skip: 'releases not read' }); continue; }
    const rhythm = releaseRhythm(list.filter((s) => Date.parse(s) <= t.getTime()), t);
    const target = parseLink(f.link);
    const then = { target, kind: 'pull', stop: 'fixed', reportedAt: f.mergedAt, fixed: { at: f.mergedAt }, released: null, registry: null, end: null, reopened: false } as unknown as Route;
    const advice = adviceOf(then, { rhythm, now: t });
    const installableAt = f.registryAt ?? f.releasedAt ?? null;
    const outIn30 = !!installableAt && Date.parse(installableAt) <= t.getTime() + WINDOW * DAY;
    const tookDays = installableAt ? Math.round((Date.parse(installableAt) - t.getTime()) / DAY * 10) / 10 : null;
    const late = rhythm.tooFew ? null : Math.round(rhythm.lastDaysAgo / Math.max(rhythm.medianDays, 1) * 100) / 100;
    out.push({ ...base, verdict: advice?.verdict ?? null, why: advice?.why.join(' ') ?? '', releases: rhythm.count, medianDays: rhythm.tooFew ? null : rhythm.medianDays, lastDaysAgo: rhythm.tooFew ? null : rhythm.lastDaysAgo, gapsLate: late, installableAt, outIn30, tookDays, dueDays: rhythm.tooFew ? null : Math.max(0, rhythm.medianDays - rhythm.lastDaysAgo) });
  }

  const judged = out.filter((x) => x.verdict);
  const share = (rows: Record<string, unknown>[]) => ({ count: rows.length, outIn30: rows.filter((x) => x.outIn30).length, share: pct(rows.filter((x) => x.outIn30).length, rows.length) });
  const wait = judged.filter((x) => x.verdict === 'Wait');
  const unsure = judged.filter((x) => x.verdict === 'Not sure');
  const waitErr = wait.filter((x) => x.tookDays !== null).map((x) => Math.abs((x.tookDays as number) - (x.dueDays as number)));
  const withRhythm = judged.filter((x) => x.gapsLate !== null);
  const limits = Object.fromEntries([1.5, 2, 3, 4].map((k) => [String(k), share(withRhythm.filter((x) => (x.gapsLate as number) <= k))]));
  const summary = {
    readAt: NOW.toISOString(), windowDays: WINDOW, source: 'S2-cases.json (merged 2026-05-01..2026-09-30)',
    fixes: fixes.length, judged: judged.length,
    skipped: Object.fromEntries([...new Set(out.filter((x) => x.skip).map((x) => String(x.skip)))].map((s) => [s, out.filter((x) => x.skip === s).length])),
    everyFix: share(judged),
    wait: { ...share(wait), dueVsActualMedianDaysOff: quantile(waitErr, 0.5) },
    notSure: share(unsure),
    notSureTooFewReleases: share(unsure.filter((x) => x.gapsLate === null)),
    notSureSlowReleases: share(unsure.filter((x) => x.gapsLate !== null)),
    // for reference only, never used to choose: the same fixes under other limits on the usual gap (rule 30 uses 10)
    gapLimits: Object.fromEntries([7, 10, 14, 21, 30, 45].map((k) => [String(k), share(withRhythm.filter((x) => (x.medianDays as number) <= k))])),
    // the late limit that rule 26 first had and that failed here (taken out on 9 Dec)
    waitUnderOldLateLimits: limits,
    reads: r.reads, fromCache: r.cached,
  };
  writeJson(join(outDir, 'S5-heldout-cases.json'), { readAt: NOW.toISOString(), rows: out });
  const cols = ['project', 'link', 'mergedAt', 'skip', 'verdict', 'why', 'releases', 'medianDays', 'lastDaysAgo', 'gapsLate', 'installableAt', 'outIn30', 'tookDays', 'dueDays'];
  writeFileSync(join(outDir, 'S5-heldout-cases.csv'), csv(out.map((x) => Object.fromEntries(cols.map((c) => [c, x[c] ?? ''])))));
  writeJson(join(outDir, 'S5-heldout-summary.json'), summary);
  log(`DONE ${JSON.stringify(summary)}`);
}
main().catch((e) => { log(`FAILED ${(e as Error).stack}`); process.exit(1); });
