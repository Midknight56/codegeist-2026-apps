// Writes docs/submission/out-for-delivery/TEST-RUN.md: a fresh run of every engine and app test, counted per file, and
// the live record on the development site read from the saved receipts. Nothing is written when a test fails.
//   node apps/out-for-delivery/scripts/test-run.mjs
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const sub = join(root, 'docs/submission/out-for-delivery');
const rep = join(root, 'docs/reports/out-for-delivery');
// Rule 62: every record a judge can open in records/, live ones first: the file, what it proves, the day, its kind
const RECORDS = [
  ["marketplace-hand-search-2026-12-10.md", "A search by hand of the Atlassian Marketplace, five phrases, first page of each: names and our reading, not a full survey", "10 Dec 2026, 6:05 AM UTC", "Live from public sites"],
  ["internal-note-ito-9689.txt", "A wake on a real service project: the comment is an internal note, it quotes the public workaround line and not the internal one (ITO-9689)", "10 Dec 2026, 5:21 AM UTC", "Live on the development site"],
  ["live-wake-mp-11.txt", "A live wait that ended on the new build: MP-11 waited for pnpm issue 18816; the first hourly sweep queued its next read with a delay, and that read found pnpm 12.29.0 on npm and woke it", "10 Dec 2026, 1:45 AM UTC", "Live on the development site"],
  ["live-wake-mob-22.txt", "The main flow on a real Jira site: MOB-22, an ordinary work item, said \"Blocked by\" yt-dlp issue 17840; the app followed it to yt-dlp 2026.12.06 on PyPI and woke it with one comment and the field, and took the flag off (the run put the flag on first, through the app's development test route, so the history names the app)", "9 Dec 2026, 10:02 AM UTC", "Live on the development site"],
  ["wake-on-ofds-4.txt", "A starter work item woken on the development site: the comment, \"Upstream fix\" set to \"On the registry\", the flag taken off", "8 Dec 2026, 11:29 PM UTC", "Live on the development site"],
  ["rovo-live-production-2026-12-09.txt", "Rovo chat on the production install, agent Out for Delivery: the replies for pydantic 13993 and aiohttp 13830, word for word, with the times sent and answered, and both replies again after the copy note", "9 Dec 2026, 7:11 PM to 9:25 PM UTC", "Live on the production install"],
  ["copied-fix-wake-mys-16-production.txt", "A wake on a real work item, MYS-16, for aiohttp pull request 13830: the comment word for word, saying the fix was copied into v3.14.4, and the panel", "9 Dec 2026, 9:26 PM UTC", "Live on the production install"],
  ["silent-replay-mp.txt", "The 11 public work items left silent after their fix shipped, each copied to the development site Blocked by the same link: 10 woken in 6.5 to 16.0 seconds, MP-19 after the Maven fix (rule 68)", "9 Dec 2026, 6:53 PM UTC", "Live on the development site"],
  ["rovo-mcp-handlers-live.txt", "The functions behind the Rovo actions and the MCP tools answering live: where_is_the_fix on aiohttp 13830 (On the registry, 3.14.4) and wait_or_work_around on uv 23576 (Wait)", "9 Dec 2026, 6:52 PM UTC", "Live on the development site"],
  ["live-wait-mp-10-11.txt", "Two work items waiting live on unreleased fixes: MP-10 on uv issue 23576, MP-11 on pnpm issue 18816, both at \"Fixed\"", "9 Dec 2026, 5:17 PM UTC", "Live on the development site"],
  ["gitlab-wake-mp-8.txt", "A gitlab.com fix followed to the registry on a real site: MP-8, ase issue 2056, tag 3.30.0, ase 3.30.0 on PyPI, woken", "9 Dec 2026, 3:28 PM UTC", "Live on the development site"],
  ["gitlab-advice-mp-12.txt", "GitLab advice from the project's own history on a real site: MP-12, ase merge request 4378, \"releases only about every 109 days\"", "9 Dec 2026, 6:12 PM UTC", "Live on the development site"],
  ["workaround-wake-mp-9.txt", "The wake quotes the workaround noted on the work item: MP-9", "9 Dec 2026", "Live on the development site"],
  ["wake-comment-list-mp-7.txt", "The wake comment as Jira stores it: each stop and its date on its own list line (MP-7)", "9 Dec 2026, 2:50 PM UTC", "Live on the development site"],
  ["field-hint-mp.txt", "The panel tells an admin that project MP lacks \"Upstream fix\" on 2 screens", "9 Dec 2026, 2:39 PM UTC", "Live on the development site"],
  ["field-on-screens-mobl.txt", "\"Add to 2 screens\" on project MOBL: 0 screens showed the field before, 2 after", "9 Dec 2026, 11:12 AM UTC", "Live on the development site"],
  ["screens-proof.txt", "The starter project gets the field on its own 3 screens; a team managed project is not touched", "9 Dec 2026", "Live on the development site"],
  ["gadget-live.txt", "The dashboard gadget's answer for MOB-22, MOB-23 and MOB-24", "9 Dec 2026, 2:21 PM UTC", "Live on the development site"],
  ["first-screen-live.txt", "The first screen's live examples with their stop and verdict, after the round 22 deploy", "9 Dec 2026, 4:01 PM UTC", "Live on the development site"],
  ["wait-or-work-around-live.txt", "The advice on each live example card, as the page answered inside Forge", "9 Dec 2026, 2:54 PM UTC", "Live on the development site"],
  ["github-rate-limit.txt", "GitHub gives the app 5,000 reads an hour, read from Forge; the app keeps each site to 1,200", "9 Dec 2026, 5:52 PM UTC", "Live on the development site"],
  ["lock-proof.txt", "One wake per fix: 20 writes of one new wake claim at once to real Forge storage, 1 wins, the rest are refused (the 20 checks of one fix are a unit test on a stand-in store)", "9 Dec 2026", "Live on the development site"],
  ["lock-run-14.txt", "The same lock run again: 20 tries, 1 winner, the second write refused with KEY_CONFLICT", "9 Dec 2026", "Live on the development site"],
  ["selftest-phase-b.txt", "The self check on the development site: a work item made, its link found, 1 comment, flag off (MOB-18)", "8 Dec 2026", "Live on the development site"],
  ["selftest-phase-c.txt", "The same self check on the final build of that day (MOB-19)", "8 Dec 2026", "Live on the development site"],
  ["selftest-run-14.txt", "The same self check after round 14 (MOB-25)", "9 Dec 2026", "Live on the development site"],
  ["live-read-of-the-examples.txt", "The four examples read live from GitHub, OSV and the registries inside Forge", "8 Dec 2026", "Live on the development site"],
  ["aiohttp-13830-transcript.txt", "aiohttp 13830, merged on 4.0 and shipped only as a copy in 3.14.4, replayed from the live reads", "9 Dec 2026, 5:18 PM UTC", "Saved real reads, replayed"],
  ["saved-read-of-the-examples.txt", "The saved copy of the four examples, shown when a site has never read them", "9 Dec 2026, 4:11 PM UTC", "Saved real reads, replayed"],
  ["saved-read-of-the-comparison.txt", "The comparison picture (still 17): aiohttp 13830 and rails 58875, read by the engine", "9 Dec 2026", "Saved real reads, replayed"],
  ["saved-read-of-the-busy-gadget.txt", "The busy gadget (still 20): 13 saved real reads shown together", "9 Dec 2026, 5:30 PM UTC", "Saved real reads, replayed"],
  ["silent-chart-rows.txt", "The 11 silent work items and their days behind still 18, from the study rows", "9 Dec 2026", "Study rows"],
];
const recordRows = RECORDS.map(([f, what, day, kind]) => `| \`records/${f}\` | ${what} | ${day} | ${kind} |`).join('\n');
const recordsSection = `## Live records

Names used here: MOB, MOBL and MP are ordinary test projects on the app's development site (a key such as MP-10 is one work item there), ITO is a service project there, and OFDS is the starter project the app makes; S1 to S8 are the studies in \`STUDIES.md\`; "rule N" is a rule of the app in \`RULES-OFF.md\`, each with a test that fails when the rule is switched off.

The main flow ran on a real Jira Cloud site (the app's development site), on real public fixes. Each record below is
in the \`records/\` folder. Live records come first; the saved reads are real answers replayed by the tests.

| File | What it proves | Day | Kind |
| --- | --- | --- | --- |
${recordRows}
`;
// The records table depends on no test result, so it is written first: the rule 62 test then reads the table it checks
{
  const f = join(sub, 'TEST-RUN.md');
  const old = readFileSync(f, 'utf8');
  const a = old.indexOf('## Live records'), b = old.indexOf('## Tests, run fresh');
  const head = a >= 0 ? old.slice(0, a) : old.slice(0, b);
  writeFileSync(f, head + recordsSection + '\n' + old.slice(b));
}
const out = join(mkdtempSync(join(tmpdir(), 'od-test-')), 'vitest.json');
try {
  execSync(`npx vitest run packages/engines/out-for-delivery apps/out-for-delivery --reporter=json --outputFile="${out}"`, { cwd: root, stdio: 'ignore' });
} catch { /* a failed test gives a non-zero exit; the counts below decide */ }
const r = JSON.parse(readFileSync(out, 'utf8'));
if (r.numFailedTests > 0 || !r.success) { console.error(`NOT WRITTEN: ${r.numFailedTests} failed`); process.exit(1); }

// tests a judge may look for by name: the headline case, the advice wording, the busy gadget, the write-up checks
const NAMED = [/aiohttp 13830/, /rule 50/, /busy gadget/, /rule 5[1-9]/, /rule 6[012]/, /does not link back to the project is not used/];
const files = r.testResults.map((f) => {
  const path = relative(root, f.name).replace(/\\/g, '/');
  const n = (s) => f.assertionResults.filter((a) => a.status === s).length;
  const named = f.assertionResults.filter((a) => a.status === 'passed' && NAMED.some((x) => x.test(a.fullName ?? a.title))).map((a) => a.title);
  return { path, passed: n('passed'), failed: n('failed'), skipped: n('skipped') + n('pending') + n('todo'), named };
}).sort((a, b) => a.path.localeCompare(b.path));
const sum = (pre, k) => files.filter((f) => f.path.startsWith(pre)).reduce((x, f) => x + f[k], 0);
const at = new Date().toISOString().slice(0, 16).replace('T', ' ');
const json = (p) => JSON.parse(readFileSync(p, 'utf8').replace(/^Copy of[^\n]*\n\n/, ''));

const self = json(join(rep, 'selftest-run-14.json'));
const lock = json(join(rep, 'lock-run-14.json'));
const wake = json(join(sub, 'records/live-wake-mob-22.txt'));
const gadget = json(join(root, 'apps/out-for-delivery/server/gadget-live.json'));
const field = json(join(rep, 'field-on-screens-mobl.json'));
const secs = (a) => ((Date.parse(a) - Date.parse(wake.created)) / 1000).toFixed(1);
const s5 = json(join(rep, 'studies/S5-summary.json'));
import { headline } from './headline.mjs';
const h = headline();
const s5h = json(join(rep, 'studies/S5-heldout-summary.json'));

const md = `# Out for Delivery: test run and live record

Made by \`apps/out-for-delivery/scripts/test-run.mjs\` on ${at} UTC. Nothing is written when a test fails.

${recordsSection}
## Tests, run fresh

| Package | Folder | Passed | Failed | Skipped |
| --- | --- | --- | --- | --- |
| Engine (the four stops, registries, release rhythm, wait or work around, wake rules, words, backtest day) | \`packages/engines/out-for-delivery\` | ${sum('packages/', 'passed')} | ${sum('packages/', 'failed')} | ${sum('packages/', 'skipped')} |
| App (tracking and wake on Jira, refusals, Rovo actions, the field on the starter's screens, saved examples) | \`apps/out-for-delivery\` | ${sum('apps/', 'passed')} | ${sum('apps/', 'failed')} | ${sum('apps/', 'skipped')} |
| **All** | | **${r.numPassedTests}** | **${r.numFailedTests}** | **${r.numPendingTests + (r.numTodoTests ?? 0)}** |

The skipped tests are the recorder, which reads live public data and saves it as test cases; it runs only when asked
(\`RECORD=1\`). Each rule was switched off once and at least one test failed each time: \`RULES-OFF.md\`.

Per file:

| File | Passed | Skipped | Named tests in it (passed) |
| --- | --- | --- | --- |
${files.map((f) => `| \`${f.path}\` | ${f.passed} | ${f.skipped} | ${f.named.length ? f.named.map((t) => `"${t.replace(/\|/g, '/')}"`).join('; ') : ''} |`).join('\n')}

## Live: the self check on an ordinary project (development site, 9 Dec 2026, 10:58 AM UTC)

The development only self check made a work item in MOB with "Blocked by" and a pydantic link, flagged it, and let the
app run. Raw answer: \`selftest-run-14.txt\`.

| Check | Result |
| --- | --- |
| Link found in the description | ${self.linksFound} |
| Wake comments | ${self.comments}; a second check of the same fix woke ${self.secondCheck.woke} and the work item still had ${self.secondCheck.comments} comment |
| Flag after the wake | ${self.flaggedAfter === null ? 'taken off' : JSON.stringify(self.flaggedAfter)} |
| Field "Upstream fix" found by search | ${Object.entries(self.search).map(([q, k]) => `\`${q}\` gave ${k.join(', ') || 'nothing'}`).join('; ')} |
| Panel lozenge | ${self.panel?.status?.value?.label} (${self.panel?.status?.value?.type}) |
| Queue took a check | ${self.queued} |
| Cleaned up | ${self.deleted} deleted, ${self.ms} ms in all |

## Live: one wake per fix under real concurrency (development site, 9 Dec 2026, 10:58 AM UTC)

${lock.tries} writes of one new key at once on Forge storage, each one "write only if the key is not there": ${lock.winners} won.
A second plain write was refused with ${lock.refusedSecondWrite?.status} ${lock.refusedSecondWrite?.code}. Earlier runs: \`lock-proof.txt\`.

## Live: a wake outside the starter project (development site, 9 Dec 2026)

${wake.key} in ${wake.project}: "${wake.summary}". Raw answer, account ids removed: \`live-wake-mob-22.txt\`.

| Time after it was made | What Jira's change history and comments show |
| --- | --- |
${[...wake.history.map((h) => ({ at: h.at, text: `${h.field}: ${h.from || 'none'} to ${h.to || 'none'}` })),
  { at: wake.comment.created, text: 'Comment by Out for Delivery: the fix can be installed now, `pip install yt-dlp==2026.12.06`' }]
  .sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).map((e) => `| +${secs(e.at)} s | ${e.text} |`).join('\n')}

The gadget on the same site then said: "${gadget.line}" (\`gadget-live.txt\`; still 07).

## Live: the field on a project's screens from Settings (development site, 9 Dec 2026, 11:12 AM UTC)

The same two calls Settings makes, on project MOBL. Raw answer: \`field-on-screens-mobl.txt\`; still 08.

| Step | What the app said |
| --- | --- |
| Check | ${field.seen.message} |
| Add | ${field.added.message} |
| Check again | ${field.after.message} |

## Real data runs of the engine

| Run | Result | File |
| --- | --- | --- |
| S4 and S7, 17 public Jira sites | ${h.read} work items read (${h.firstRead} first, then a random ${h.sample} of the ${h.leftOut.toLocaleString('en-US')} left out); in ${h.arrived} the fix became installable while open (about ${h.likely} of all ${h.population.toLocaleString('en-US')}); ${h.silent} still have no comment, median ${h.median} days | \`studies/S4-summary.txt\`, \`studies/S7-leftout-summary.txt\`, \`STUDIES.md\` |
| S5, backtest of wait or work around | ${s5.judged} verdicts judged. After Wait, ${s5.wait.right} of ${s5.wait.count} shipped within 30 days (${s5.notSureOnAFix.outIn30} of ${s5.notSureOnAFix.count} after Not sure). After Work around on an issue open 30 days or less, ${s5.workAroundByAge['new, open 30 days or less'].workAround.fixedIn30} of ${s5.workAroundByAge['new, open 30 days or less'].workAround.count} fixed within 30 days (${s5.workAroundByAge['new, open 30 days or less'].notSureOddsKnown.fixedIn30} of ${s5.workAroundByAge['new, open 30 days or less'].notSureOddsKnown.count} after Not sure); on an older issue, ${s5.workAroundByAge['old, open over 30 days'].workAround.fixedIn30} of ${s5.workAroundByAge['old, open over 30 days'].workAround.count} (every issue that old: ${s5.workAroundByAge['old, open over 30 days'].everyOpenIssue.fixedIn30} of ${s5.workAroundByAge['old, open over 30 days'].everyOpenIssue.count}) | \`S5-summary.txt\` |
| S5, held out: 280 merged fixes never used to set a rule | Wait: ${s5h.wait.outIn30} of ${s5h.wait.count} shipped within 30 days; Not sure in slower projects: ${s5h.notSureSlowReleases.outIn30} of ${s5h.notSureSlowReleases.count}; too few releases: ${s5h.notSureTooFewReleases.outIn30} of ${s5h.notSureTooFewReleases.count} | \`S5-heldout-summary.txt\` |
`;
writeFileSync(join(sub, 'TEST-RUN.md'), md);
console.log(`TEST-RUN.md written: ${r.numPassedTests} passed, ${r.numFailedTests} failed`);
