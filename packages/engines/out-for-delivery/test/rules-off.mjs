// Turns each rule off in turn (a plain text change in the engine), runs the engine tests, and puts the rule back.
// Every rule must make at least one test fail when it is off. Run from the repo root:
//   node packages/engines/out-for-delivery/test/rules-off.mjs   (WRITE=1 also rewrites docs/reports/out-for-delivery/RULES-OFF.md, losing its notes)
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const SRC = 'packages/engines/out-for-delivery/src/';
const OFF = [
  ['1 not planned is never Fixed', 'resolve.ts', "issue.state_reason === 'not_planned' || issue.state_reason === 'duplicate'", 'false'],
  ['2 Released needs a release that holds the commit', 'resolve.ts', "c.status === 'behind' || c.status === 'identical'", "c.status !== 'x'"],
  ['3 the first release, oldest first', 'resolve.ts', '.sort((a, b) => String(a.published_at).localeCompare(String(b.published_at)));', '.sort((a, b) => String(b.published_at).localeCompare(String(a.published_at)));'],
  ['4 no prerelease unless asked', 'resolve.ts', '(pre || !x.prerelease)', 'true'],
  ['5 tag to version, no guess', 'tags.ts', 'return tagPkg.toLowerCase() === name.toLowerCase() && VERSION.test(v) ? v : null;', 'return VERSION.test(v) ? v : null;'],
  ['6 a withdrawn version is pulled', 'registry.ts', 'if (a.json.deprecated) return', 'if (false) return'],
  ['7 reopened goes back to Reported', 'resolve.ts', "if (issue.state_reason === 'reopened') {", 'if (false) {'],
  ['8 a moved item is followed', 'resolve.ts', "const t = now && now.host === 'github' ? now : asked;", 'const t = asked;'],
  ['10 a failed read keeps the last good read', 'resolve.ts', "if (prev && e instanceof ReadError && e.kind !== 'bad-link') {", 'if (false) {'],
  ['11 too few releases to tell', 'rhythm.ts', 'if (t.length < floor) return { tooFew: true, count: t.length };', ''],
  ['11 too few cases to tell', 'rhythm.ts', 'if (atRisk < floor) return { tooFew: true, cases: atRisk };', ''],
  ['12 one fix wakes once', 'wake.ts', "if (t.wokenFix === fixId) return { act: false, why: 'Already woken for this fix.' };", ''],
  ['13 a done work item is never moved', 'wake.ts', "removeFlag: true, moveTo: item.done ? null : settings.moveTo ?? null, fixId };\n}\n\nexport function markWoken", "removeFlag: true, moveTo: settings.moveTo ?? null, fixId };\n}\n\nexport function markWoken"],
  ['14 see also does not wake', 'links.ts', 'const wake = (yes >= 0 && yes > no)', 'const wake = (yes >= 0)'],
  ['15 a version not in the record is refused', 'checker.ts', 'if (allowed.has(v)) continue;', 'continue;'],
  ['16 presentation view scrubs names', 'words.ts', 'const say = (s: string) => (o.presentation ? scrub(s, names) : s);', 'const say = (s: string) => s;'],
  ['17 checks stop at the monthly cap', 'schedule.ts', 'if (!o.meterOk) return { checks: [], banner: FAIR_USE_BANNER };', ''],
  ['18 dead wait is zero on the same day', 'rhythm.ts', 'const end = after ?? now.getTime();', 'const end = now.getTime();'],
  ['19 a 304 gives back the saved body', 'read.ts', 'if (a.status === 304 && saved) {', 'if (false) {'],
  ['21 closed with no change is not traced', 'resolve.ts', "r.end = 'untraced';", "r.end = null;"],
  ['22 one read per upstream item', 'schedule.ts', 'return { checks: [...due.entries()]', 'return { checks: [...trackers.filter((t) => due.has(t.key)).map((t) => [t.key, 0] as [string, number])]'],
  ['23 work around only when a fix soon is unlikely', 'words.ts', '  return od.inHundred < 10', '  return true'],
  ['26 Wait only with a known release rhythm', 'words.ts', "if (!rh || rh.tooFew) return", 'if (false) return'],
  ['27 an advisory fix is never dated after its registry day', 'resolve.ts', "if (r.registry?.at && Date.parse(r.registry.at) < Date.parse(r.fixed.at)) r.fixed.at = r.registry.at;", ''],
  ['29 Wait says it is not a promise', 'words.ts', ", WAIT_IS_NOT_A_PROMISE] };", '] };'],
  ['30 Wait only for a project that releases about every 10 days or more often', 'words.ts', 'if (rh.medianDays > WAIT_GAP_DAYS) return', 'if (false) return'],
  ['31 an old issue says age alone tells', 'words.ts', 'age > OLD_ISSUE_DAYS ? OLD_ISSUES_SELDOM_FIXED : ', ''],
  ['32 presentation view keeps only the version of an install line', 'words.ts', ".replace(/\\bthe project (?=\\d+\\.\\d)/g, 'version ')", ''],
  ['36 GitLab issues and merge requests follow the four stops', 'resolve.ts', "if (target.host === 'gitlab') return await resolveGitlab(", "if (false) return await resolveGitlab("],
  ['35 Work around says it is advice from past cases', 'words.ts', ", WORK_AROUND_IS_NOT_A_PROMISE] }", '] }'],
  ['34 the wake comment puts each stop on its own list line', 'wake.ts', ".map((x) => `${BULLET}${x}`).join('\\n')", ".join(' ')"],
  ['25 the backtest sees only that day', 'history.ts', "const fixed = r.fixed && Date.parse(r.fixed.at) <= at ? r.fixed : null;", 'const fixed = r.fixed;'],
  ['24 the gadget week is 7 days', 'words.ts', '(age >= 0 && age <= 7 * 864e5 ? week : earlier)', '(age >= 0 ? week : earlier)'],
];

const rows = [];
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
for (const [rule, file, rawFrom, rawTo] of OFF) {
  if (ONLY && !ONLY.some((o) => rule.startsWith(o + ' '))) continue;
  const path = SRC + file;
  const before = readFileSync(path, 'utf8');
  // a file saved with Windows line ends gets the same line ends in the text to switch off
  const crlf = before.includes('\r\n');
  const from = crlf ? rawFrom.replace(/\r?\n/g, '\r\n') : rawFrom;
  const to = crlf ? rawTo.replace(/\r?\n/g, '\r\n') : rawTo;
  if (!before.includes(from)) { rows.push(`| ${rule} | ${file} | TEXT NOT FOUND |`); continue; }
  writeFileSync(path, before.replace(from, to));
  let failed = 0;
  try {
    execSync('npx vitest run packages/engines/out-for-delivery --reporter=json --outputFile=.rules-off.json', { stdio: 'ignore' });
  } catch { /* failures exit non zero */ }
  try { failed = JSON.parse(readFileSync('.rules-off.json', 'utf8')).numFailedTests; } catch { failed = -1; }
  writeFileSync(path, before);
  rows.push(`| ${rule} | ${file} | ${failed} |`);
  console.log(rule, failed);
}
const out = ['| Rule switched off | File | Tests that fail |', '| --- | --- | --- |', ...rows].join('\n');
if (!ONLY && process.env.WRITE) writeFileSync('docs/reports/out-for-delivery/RULES-OFF.md', `# Out for Delivery: each rule switched off\n\nRun: \`node packages/engines/out-for-delivery/test/rules-off.mjs\` on ${new Date().toISOString().slice(0, 10)}. Each rule is removed by a plain text change, the engine tests run, and the rule is put back. A rule with 0 failing tests would be untested.\n\n${out}\n`);
console.log(out);
