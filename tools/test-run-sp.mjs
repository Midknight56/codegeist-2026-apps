// Runs the tests and the browser walks of Made By, Cold Verdict and Loan Home, writes what happened to
// docs/submission/<app>/TEST-RUN.md, and puts the same counts in the app's JUDGES.md. Nothing is written for an app
// with a failure. Run from the repo root: node tools/test-run-sp.mjs [made-by|cold-verdict|loan-home ...]
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const NAMES = { 'made-by': 'Made By', 'cold-verdict': 'Cold Verdict', 'loan-home': 'Loan Home' };
// What was seen on a real site, taken by hand in a browser on the development install. A script does not repeat these.
const REAL_SITE = {
  'made-by': [
    'Seen on a real site, 9 December 2026, in a Rovo chat: the agent proposed that a file was edited with AI, and the proposal waited on the Assets screen for a person to accept it (`stills/03-agent-proposes-live.png`).',
    'Seen on a real site, 9 December 2026, called from the shell with curl and the Jira REST API, no browser (`LIVE-RUN.txt`): the build step (HTTP 409 and the STOP text with the key, 401 without it or with a wrong one, 400 for a body that is not JSON, HTTP 200 and CLEAR for build 0.42); the Jira workflow validator (a work item whose Fix version is 0.41 stays in To Do and Jira answers HTTP 400 with the STOP text, a work item with no Fix version or with 0.42 moves, HTTP 204); the release notice (releasing version 0.41 made the work item "Release 0.41 went out while the gate said STOP", written by the app). The CLEAR half needed "Add all 7" and "Mark the roll as checked" pressed on screen by the site admin; `LIVE-RUN.txt` says why that site needed the second press and a sample loaded today does not.',
    'Seen on a real site, 9 December 2026 (midknight-dev), in a Rovo chat: asked to write that no generative AI was used, the agent showed a confirm card for "Save a statement", a person confirmed, and the app refused and kept the try on "Outputs" (`stills/agent-refuses-live.png`). The gate at CLEAR for build 0.42 on the same site is `stills/clear-0.42-live.png`.',
    'Seen on a real site, 9 December 2026 (midknight-dev): "Read the work" on project MYS read 9 work items and put 1 person on the roll with 2 days of work (`stills/roll-from-a-jira-project-live.png`, the name hidden). MYS is a project Made By did not make; its history comes from our own earlier checks.',
    'Not on a real site: the Marketplace install. `BUILD-STEP.txt` is the earlier run on the maker\'s computer.',
  ],
  'cold-verdict': [
    'Seen on a real site, 9 December 2026, in a Rovo chat: the agent wrote the deviation note for record NWD-103 and saved it, naming Rule 6a; the note is on the record (`stills/02-the-agent-writes-the-note.png`).',
    'Seen on a real site, 9 December 2026 (midknight-dev): the unattended step. A logger file attached to a work item through the REST API was listed by the app as arrived within 17 seconds (work item MYS-9). The note the app wrote on the work item itself, "Cold Verdict: the logger file truck_7.csv arrived and is not judged yet. Open the Cold Verdict box on this work item, give the lot number and judge it.", was read back through the REST API, not pictured. A packing list (a `.txt` with no readings) attached after it made no second note, and the Forge logs for the quarter hour held no error line; both were read from the shell. The file was then judged from that work item as lot CSV-7: Release, 2 of 72 allowed hours used (`stills/csv7-judged-live.png`).',
    'Seen on the same real site later that day, with the app on production: three files attached to work item MYS-15 waited as arrived (`stills/attachment-trigger-live.png`) and were judged from that list as lot L-LIVE: 26, 57, then 76 of 72 allowed hours, Release, Release, Hold by rule 6a (`stills/lot-of-three-live.png`). A work item, MYS-17, was opened for the hold, a person rejected it, and the decision was written there as a comment, read back through the REST API (`stills/hold-decided-live.png`, the name blurred). A PDF report attached to MYS-10 was read, 80 readings, Release (`stills/pdf-read-live.png`). With the allowance of a published label, a one trip file that went out of the fridge and back was held by rule 6d (`stills/label-rule-live.png`).',
    '"Find my team" on the real site listed groups that only give access to a product, with a red line. Fixed with tests first: an answer with no team now says so in a plain line and shows no access group. The fixed line was then seen on the real site (`stills/find-my-team-live.png`).',
    'Seen on a real site, 10 December 2026: on a service project the "file arrived" note is internal, on a software project an ordinary comment (`records/internal-note-ito-9689.txt`).',
    'Which pictures are from a real site: those ending `-live`, `stills/lot-held-on-a-real-site.png` and `stills/02-the-agent-writes-the-note.png`. Every other picture is the app\'s own screens with the site stood in; its names and work item keys are made up for it, and its record numbers are a separate series from the live ones.',
    'The first try of a PDF from a work item had found a fault the walks did not: the work item door listed only CSV, TSV and TXT files. It was fixed with a walk first, and the retry above read the PDF.',
    'Seen at the function boundary, not through the site\'s own tool connection: an outside agent\'s calls of `list-lots`, `judge-record` and `simulate-excursion`, written out in `MCP-TRANSCRIPT.txt`. The connection itself needs a signed in site admin.',
  ],
  'loan-home': [
    'Seen on a real site, 9 December 2026, in a Rovo chat: the agent declined by itself to claim no new damage; asked to call the action anyway, it showed its confirm card, and the action answered "Not saved. The text says there is no new damage, but new or changed marks are on record." (`stills/08-agent-refuses-on-a-real-site.png`).',
    'Seen on a real site, 9 December 2026 (midknight-dev): closing refused with "5 marks are not accounted for" (`stills/close-refused-live.png`); after the marks were decided and the app opened a follow up work item in project MYS, closing refused with "Work item MYS-18 is not done (To Do)" (`stills/closing-waits-live.png`); after that work item was moved to Done, the loan closed and was locked (`stills/closing-done-live.png`). In an earlier run the return packet was attached to a work item as an HTML file (`stills/packet-attach-live.png`).',
    'Seen on the same site: the board with "Where the damage happened", 2 marks while the borrower had it and 1 on the way back (`stills/board-live.png`), and "When did it appear?" for the scratch on HM-003 (`stills/journey-strip-live.png`).',
    'The box "Closing waits until every follow up work item is done" is on when the loan is loaded on a new site. Settings a person saved before are never overwritten: on the site used for these pictures it was off and was ticked in Settings.',
    'Not on a real site: the paper upload. The file box takes a file from the disk, and the browser tool used for the run could not choose one. Its walk stands in the site.',
  ],
};
const wanted =process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(NAMES);
const vitest = join(root, 'node_modules', 'vitest', 'vitest.mjs');
let failed = false;

for (const app of wanted) {
  const work = mkdtempSync(join(tmpdir(), 'test-run-'));
  const json = join(work, 'out.json');
  spawnSync(process.execPath, [vitest, 'run', app, '--reporter=json', `--outputFile=${json}`], { cwd: root, timeout: 300000 });
  const r = JSON.parse(readFileSync(json, 'utf8'));
  rmSync(work, { recursive: true, force: true });
  const files = r.testResults.length;

  const folder = join(root, 'apps', app);
  const walks = readdirSync(join(folder, 'test')).filter((f) => f.endsWith('.e2e.mjs')).sort().map((name) => {
    const w = spawnSync(process.execPath, [join('test', name)], { cwd: folder, timeout: 240000, encoding: 'utf8' });
    const ok = w.status === 0;
    console.log(`${app} ${name}: ${ok ? 'passed' : 'FAILED'}`);
    if (!ok) console.log(String(w.stdout).slice(-1200), String(w.stderr).slice(-600));
    return { name, ok };
  });

  const bad = r.numFailedTests + (r.success ? 0 : 1) + walks.filter((w) => !w.ok).length;
  console.log(`${app}: ${r.numPassedTests} of ${r.numTotalTests} tests in ${files} files, ${walks.filter((w) => w.ok).length} of ${walks.length} walks`);
  if (bad) { failed = true; continue; }

  const day = new Date().toISOString().slice(0, 10);
  writeFileSync(join(root, 'docs', 'submission', app, 'TEST-RUN.md'), [
    `# ${NAMES[app]}: the last test run`,
    '',
    `Run on ${day} by \`node tools/test-run-sp.mjs ${app}\`, which writes this file only when everything passes.`,
    '',
    '| What | Result |',
    '| --- | --- |',
    `| Tests (\`npx vitest run ${app}\`) | ${r.numPassedTests} of ${r.numTotalTests} passed, in ${files} files |`,
    `| Browser walks (real screens and server code, the site's answers stood in) | ${walks.length} of ${walks.length} passed |`,
    '',
    '## What the walks run, and what they stand in',
    '',
    'Real in a walk: the screens, in a headless browser; the server code of the app; the rules engine.',
    '',
    'Stood in: the site. Its storage is kept in memory, its answers (projects, work items, attached files, people, pages and the work graph) are written in the walk, and the bridge between screen and server is a local function. No chat model runs: a walk calls an action as the agent would. So a walk proves what the app does with an answer, not that a real site gives that answer.',
    '',
    '## Runs on a real Jira site',
    '',
    ...REAL_SITE[app],
    '',
    '## The walks',
    '',
    ...walks.map((w) => `* \`apps/${app}/test/${w.name}\`: passed`),
    '',
    '## The test files',
    '',
    `Together they add up to ${r.numPassedTests} tests in ${files} files: the app's own and its rules engine's.`,
    '',
    ...r.testResults.map((t) => `* \`${t.name.replace(/\\/g, '/').split('/').slice(-4).join('/').replace(/^.*?(apps|packages)\//, '$1/')}\`: ${t.assertionResults.length}`).sort(),
    '',
  ].join('\n'));

  const guide = join(folder, 'JUDGES.md');
  const text = readFileSync(guide, 'utf8');
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const line = `In the repository: \`npm install\`, then \`npx vitest run ${app}\`. Expect ${r.numPassedTests} tests to pass in ${files} files. The last run, with the ${walks.length} browser walks, is written in \`docs/submission/${app}/TEST-RUN.md\`.`;
  const next = text.replace(/(## Check the code\r?\n\r?\n)[^\r\n]*/, `$1${line}`);
  if (next === text && !text.includes(line)) { console.log(`${app}: no "Check the code" line in ${guide}`); failed = true; continue; }
  writeFileSync(guide, next.endsWith(nl) ? next : next + nl);
  // a count in the write-up is the count of this run, never typed by hand
  const post = join(root, 'docs', 'submission', app, 'devpost.md');
  const wrote = readFileSync(post, 'utf8');
  const counted = wrote.replace(/Tests: \d+ \(`TEST-RUN\.md`\)/, `Tests: ${r.numPassedTests} (\`TEST-RUN.md\`)`);
  if (counted !== wrote) writeFileSync(post, counted);
}
// every picture a write-up names must exist: a name left in a text after its file went is a failure of the run
const pics = spawnSync(process.execPath, [join(root, 'tools', 'pictures-check-sp.mjs'), '--fix', ...wanted], { cwd: root, encoding: 'utf8' });
console.log(String(pics.stdout).trim());
if (pics.status !== 0) failed = true;
process.exit(failed ? 1 : 0);
