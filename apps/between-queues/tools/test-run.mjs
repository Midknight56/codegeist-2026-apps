// Runs Between Queues' tests fresh and writes docs/submission/between-queues/TEST-RUN.md: the count per package and
// per file, and the live write and undo record from the development site (receipts/v7-write.json, v7-opening.json, v7-hourly.json and v7-remove.json, made by the
// development-only self test). Nothing is written if a test fails. Run from the repo root:
//   node apps/between-queues/tools/test-run.mjs
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..', '..', '..');
const vitest = join(root, 'node_modules', 'vitest', 'vitest.mjs');
const PACKAGES = [
  { name: 'Engine (rule reader, possible tickets, split, repair, set repair, saved check, pairs)', path: 'packages/engines/between-queues' },
  { name: 'App (Jira reads, write and undo, filter edit guard, scheduled watch, set repair, Rovo actions and MCP tools, page helpers)', path: 'apps/between-queues' },
];
const rows = [];
// every describe and test title with the runner's own count of tests under it, for the number check in the docs
const blocks = {};
let failed = 0;
for (const p of PACKAGES) {
  const work = mkdtempSync(join(tmpdir(), 'bq-test-run-'));
  const json = join(work, 'out.json');
  spawnSync(process.execPath, [vitest, 'run', p.path, '--reporter=json', `--outputFile=${json}`], { cwd: root, timeout: 300000 });
  const r = JSON.parse(readFileSync(json, 'utf8'));
  rmSync(work, { recursive: true, force: true });
  failed += r.numFailedTests + (r.numFailedTestSuites ?? 0);
  for (const f of r.testResults) for (const a of f.assertionResults) for (const t of new Set([...a.ancestorTitles, a.title])) blocks[t] = (blocks[t] ?? 0) + 1;
  rows.push({ ...p, passed: r.numPassedTests, failed: r.numFailedTests, files: r.testResults.map((f) => ({ file: relative(root, f.name).replace(/\\/g, '/'), n: f.assertionResults.length, bad: f.assertionResults.filter((a) => a.status !== 'passed').length })) });
}
if (failed) { console.error(`${failed} tests failed; TEST-RUN.md not written`); process.exit(1); }

// Round 44 (judge B, round 43): two counts. These files check the write-up, the judge files, the captions, the picture
// counts and the public copy's rules, not what the product does. Every other file tests product logic. A name here
// that is not a test file stops the run, so the list cannot go stale without a failure.
const WRITEUP = new Set(['community-terms', 'desk-not-search', 'doc-counts', 'first-screen', 'labels-match-screens', 'marketplace-terms', 'no-email', 'no-owner-name', 'numbers-match-counts', 'one-filled-button', 'privacy-reads', 'watch-words', 'round-43', 'round-44', 'round-45', 'round-46', 'round-47', 'round-48', 'round-49']
  .map((n) => `apps/between-queues/test/${n}.test.ts`));
const allFiles = rows.flatMap((r) => r.files);
for (const f of WRITEUP) if (!allFiles.some((x) => x.file === f)) { console.error(`${f} is in the write-up list but ran no tests; TEST-RUN.md not written`); process.exit(1); }
const kindOf = (f) => (WRITEUP.has(f) ? 'write-up or pictures' : 'product logic');
const writeupN = allFiles.filter((f) => WRITEUP.has(f.file)).reduce((n, f) => n + f.n, 0);

const R = (f) => JSON.parse(readFileSync(join(root, 'docs/reports/between-queues/receipts', f), 'utf8'));
const w = R('v7-write.json');
const o = R('v7-opening.json').opening;
const gone = R('v7-remove.json').remove.line;
const h = R('v7-hourly.json');
// the run still 14 shows: the labels sample's check on project BQL, from the daily log kept in raw/
const bql = readFileSync(join(root, 'docs/submission/between-queues/raw/daily-watch-log-dev-2026-12-10.txt'), 'utf8').split('\n').find((l) => l.includes('watch site:'))?.replace(/^INFO\s+\S+\s+\S+\s+/, '').trim();
if (!bql || !bql.includes('"checked":3,"passed":0,"failed":2')) throw new Error('the daily line is not in raw/daily-watch-log-dev-2026-12-10.txt as expected');
const hw = h.checks[0].watch;
const watchW = w.watchAfterWrite.watch;
const watchU = w.watchAfterUndo.watch;
const total = rows.reduce((n, r) => n + r.passed, 0);
const when = new Date().toISOString().slice(0, 16).replace('T', ' ');
const md = `# Between Queues: test run and live record

Made by \`apps/between-queues/tools/test-run.mjs\` on ${when} UTC. Nothing is written when a test fails.

## Tests, run fresh

| Package | Folder | Passed | Failed |
| --- | --- | --- | --- |
${rows.map((r) => `| ${r.name} | \`${r.path}\` | ${r.passed} | ${r.failed} |`).join('\n')}
| **All** | | **${total}** | **0** |

What they test:

| Kind | Passed |
| --- | --- |
| Product logic: the engine, the server and the page code | ${total - writeupN} |
| The write-up, the judge files, captions, picture counts and the public copy's rules | ${writeupN} |

The shared kit (\`packages/kit\`, used by every app in this repository) has its own tests. They are not in these counts.

Per file:

| File | Tests | Kind |
| --- | --- | --- |
${allFiles.map((f) => `| \`${f.file}\` | ${f.n} | ${kindOf(f.file)} |`).join('\n')}

What the tests prove, and what they do not. \`server.test.ts\` runs the app against a fake Jira, and that fake answers each search with the engine's own reader. So those tests prove the app's flow (saving, writing, undo, partial reads, the daily run), not that the reader agrees with Jira. The independent proof is elsewhere: \`recorded-jira.test.ts\` replays Jira's own recorded answers for 10 rules on 166 real XWiki tickets and fails on any search it has no recording for, the reader-against-Jira files in PROOF.md compare keys with Jira's own search, and the live records below read a real Jira site.

The daily run at scale. \`server.test.ts\`, "round 41: the daily run at scale", saves 200 checks for 10 people (20 each, the most one person may keep) and gives each check 2.7 s on a stood in clock, the speed of the first daily run below (3 in 8,135 ms). One run checks 7 and leaves 193 waiting, because the 8th would start at 21.6 s, past the 20 s budget. Each next run goes on in order from the first check the last run did not reach, with no repeats, and all 200 have had their turn after 29 runs, not after 28. With the budget check taken out, 3 of these 4 fail; with the start point taken out, 2 of them fail.

## Which sample each live record and picture used

Two samples were made on our development site on 9 December 2026, both from the same public Hadoop week of 10 tickets.
First the component sample on project BQ (filter "BQ every other component", \`component != common\`). Our account could
not delete its tickets, so "Let go of the sample, keep its tickets" released them, deleting nothing. Then the labels sample
on project BQL (filter "BQL every other label", \`labels != common\`), the one the guide and the pictures use.

| Sample | Live records | Pictures |
| --- | --- | --- |
| Labels, project BQL | The daily run at 13:27 UTC on 10 December 2026 (below); \`raw/live-first-screen-jira-labels-2026-12-09.json\`; the filter edit run on "BQL every other label", 3:01 PM and 3:02 PM site time on 10 December 2026, in PROOF.md | Stills 14, 24, 29, 30 and 31, gallery 02, 03 and 10, taken live |
| Component, project BQ | The first screen, the write and undo, and the 11:06 UTC scheduled watch run (below); the first filter edit run, on "BQ every other component" on 9 December 2026, in PROOF.md | The 9 film frames in \`film/guard-live/\`, taken live (they show the filter "BQ every other component") |
| None: the page on a stand-in site, labels sample on BQL | none | Stills 08 to 13, 18 and 22 (built by \`tools/shot.mjs\`) |

## Live: the first screen on a site with saved filters (development site)

Called the same \`opening\` handler the page calls on first open, with the sample project in place. The self test runs it
as the app, because no person is signed in to a web call; on the page it runs as the person. It read ${o.read} saved
filters and queues (the handler's own count in this run), found ${o.pairs} pair meant to split one project, checked ${o.checked}, and opened on
${o.input.first.name ? `"${o.input.first.name}" and "${o.input.second.name}"` : 'the pair'} inside \`${o.input.scope.jql}\`: "${o.headline}" Missing: ${o.missing.join(', ')}.
The sample's tickets copy the public Hadoop week in order, so BQ-1, BQ-2, BQ-3 and BQ-5 stand for HADOOP-16295,
HADOOP-16296, HADOOP-16297 and HADOOP-16300, the four with no component. No still shows this run: still 18 is the same kind of screen on the stand-in page (project BQL, 2 pairs).

## Live: write the repair into a saved filter, then undo (development site, ${w.watchAfterWrite.tally.at.slice(0, 10)})

This run was on the component sample on project BQ, so its filters read \`component\`. Stills 09 and 10 show the same steps on the labels sample, where the filter is "BQL every other label" (\`labels != common\`).

Run on \`one-atlas-jxyk.atlassian.net\` through the same handlers the page calls (\`writeRepair\`, \`undoRepair\`,
\`runCheck\`, and \`watchAll\`, the watch job's own function), on the sample project's two real saved filters. The filter
text is read from Jira with \`GET /rest/api/3/filter/{id}\` before and after each change. The raw answer is
\`LIVE-WRITE-UNDO.txt\` in this folder; every line below is copied from it.

| Step | What Jira held or the app said |
| --- | --- |
| Before | Filter "${w.before.filter}": \`${w.before.jql}\`. Check: "${w.before.line}" Missing: ${w.before.missing.join(', ')} |
| Save as a check | Remembers ${w.saved.remembered.length} tickets: ${w.saved.remembered.join(', ')} |
| Preview the repair | Text to confirm: \`${w.preview.confirmText}\`. Tested on the same tickets: "${w.preview.afterLine}" |
| Write with any other text | Refused: "${w.refusedOtherText}" |
| Write the confirmed text | Old: \`${w.written.old}\`. Stored: \`${w.written.stored}\`. Read back from Jira: \`${w.written.readBack}\`. Same as asked: ${w.written.sameAsAsked}. Check: "${w.written.afterLine}" |
| Run the saved check | "${w.runAfterWrite}" |
| Watch job | "${watchW.line}" |
| Undo | Read back from Jira: \`${w.undone.readBack}\` |
| Check again | "${w.afterUndo.line}" Missing: ${w.afterUndo.missing.join(', ')} |
| Watch job | "${watchU.line}" Rule change since the pass: second rule, then \`${watchU.change.from}\`, now \`${watchU.change.to}\` |
| Run the saved check | "${w.runAfterUndo.line.split('. ').slice(0, 2).join('. ')}. ..." |
| Hand to the real scheduled watch | The failing check was copied, unchanged, into the site's real storage under the self test's own account at ${h.handedToHourlyAt.slice(11, 19)} UTC, where the scheduled trigger runs it |
| Clean up | The self test's copy deleted; undo records left: ${w.undoLeft}. After the real scheduled run (below): the handed check removed, then the self test's own sample on the development site one-atlas-jxyk.atlassian.net, on the morning build (before 11:11 UTC), whose sample still made its own project: "${gone}". The current build makes no project. |

The two Watch job rows above are the self test calling the watch job's function by hand, right after the write
(${watchW.at.slice(11, 19)} UTC) and right after the undo (${watchU.at.slice(11, 19)} UTC).

## Live: the daily run that still 14 and gallery 03 show (development site)

The labels sample's saved check on project BQL (filters "BQL common" and "BQL every other label"), failing on purpose.
The daily trigger ran by itself at 13:27 UTC (8:27 AM Jamaica time) on 10 December 2026, its first run after version 7.31.0 made the watch daily. Its own log line:

\`${bql}\`

The card in still 14 reads "Daily watch, Dec 10, 8:27 AM:" and then "Failed. 4 of 4 remembered tickets are in the wrong place: BQL-5, BQL-3, BQL-2, BQL-1."
The other two of the 3: the Facilities service desk failed (its card under "Your saved service desk" showed a failed daily badge, read live on the Saved checks tab by the project lead at about 9:10 AM Jamaica time), and the check on project BQ is the unread 1 (its card, above the BQL card in still 14, has a grey "Not read" badge, the person's own older pass after "Your last run", and the daily line "The daily run could not read this check to the end. Run it yourself.", stored before version 8.0.0 added the reason to that line; under it, "The rules are not shown, because a filter or queue behind this check could not be read as you.").
The runs before version 7.31.0 made the watch daily: \`raw/hourly-watch-log-dev-2026-12-09.txt\`.

## Live: an earlier real scheduled watch run, on the self test's handed check (development site)

This run was on project BQ, before the BQL sample existed. Nobody called it. The scheduled trigger ran by itself and stored this on the handed check:

| What | Value |
| --- | --- |
| Function | \`${h.scheduledRun.functionKey}\` (the scheduled trigger, before version 7.31.0 made the watch daily), invocation \`${h.scheduledRun.invocationId}\` |
| When | ${h.scheduledRun.ts} (${Math.round((Date.parse(h.scheduledRun.ts) - Date.parse(h.handedToHourlyAt)) / 60000)} minutes after the hand-over) |
| Its log line | \`${h.scheduledRun.message}\` |
| What it stored | "${hw.line}" Rule change since the pass at ${hw.lastPassed.at.slice(11, 19)} UTC: second rule, then \`${hw.change.from}\`, now \`${hw.change.to}\` |

Read back with the self test step \`read-watch\`; the log line is from
\`forge logs -e development --verbose\`.

The watch job runs as the app, so beyond the check's own remembered tickets it names only tickets Jira's permission check clears for the owner
(\`apps/between-queues/server/core.ts\`, \`watchOf\` and \`withNew\`; tests "names a ticket made after the save" and "flags a check that fails after a filter edit, by key and with
the rule change since it last passed").
`;
writeFileSync(join(root, 'docs/submission/between-queues/TEST-RUN.md'), md);
writeFileSync(join(root, 'docs/reports/between-queues/receipts/test-counts.json'), JSON.stringify({ total, files: Object.fromEntries(rows.flatMap((r) => r.files).map((f) => [f.file, f.n])), blocks }, null, 1) + '\n');
writeFileSync(join(root, 'docs/submission/between-queues/LIVE-WRITE-UNDO.txt'), `The development-only self test's raw answer for the live write and undo (phase=write&keep=1), ${w.watchAfterWrite.tally.at} UTC, on one-atlas-jxyk.atlassian.net. It ran on the version 6 sample, whose filters read component; version 7 adds the sample with labels instead (JUDGES.md A1, stills 09 and 10).\n\n${JSON.stringify(w, null, 1)}\n\nThen the real scheduled watch run (before version 7.31.0 made the watch daily), read back with phase=read-watch, and its line from forge logs:\n\n${JSON.stringify(h, null, 1)}\n`);
// every whole-run test count a judge reads is this run's total (checked by test/doc-counts.test.ts)
for (const f of ['docs/submission/between-queues/devpost.md', 'docs/submission/between-queues/listing.md', 'docs/submission/between-queues/help.md',
  'docs/submission/between-queues/PROOF.md', 'docs/reports/between-queues/PRODUCTION.md', 'docs/submission/between-queues/gallery/CAPTIONS.md',
  'apps/between-queues/JUDGES.md', 'apps/between-queues/README.md']) {
  let text;
  try { text = readFileSync(join(root, f), 'utf8'); } catch { continue; }
  const next = text.replace(/\b(\d{3,}) tests\b/g, `${total} tests`);
  if (next !== text) writeFileSync(join(root, f), next);
}
console.log(`TEST-RUN.md written: ${rows.map((r) => `${r.path} ${r.passed}`).join(', ')}, all ${total}`);
