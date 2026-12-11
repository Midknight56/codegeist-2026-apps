// Study S8: does "wait or work around" beat a plain rule? It reads the held-out cases of S5 (never used to set the
// rules) and scores the app's advice against plain rules a team could write in a Jira automation rule.
//   Work around (open issues, S5 run on the S4 Jira cases): right when the fix was not made within 30 days.
//   Wait (merged fixes, S5 held-out): right when the fix could be installed within 30 days.
//   node study/s8-baseline.mjs <studiesDir>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const dir = process.argv[2];
const rows = (f) => { const d = JSON.parse(readFileSync(join(dir, f), 'utf8')); return (Array.isArray(d) ? d : d.rows).filter((r) => !('skip' in r)); };
const score = (list, said, right) => { const s = list.filter(said); const ok = s.filter(right).length; return { said: s.length, right: ok, share: s.length ? Math.round((ok / s.length) * 1000) / 10 : null }; };

const open = rows('S5-S4-heldout-cases.json').filter((r) => r.stopThen === 'reported');
const notFixed = (r) => !r.fixIn30;
const workAround = {
  cases: open.length,
  app: score(open, (r) => r.verdict === 'Work around', notFixed),
  'plain rule: open over 30 days': score(open, (r) => r.ageDays > 30, notFixed),
  'plain rule: every open issue': score(open, () => true, notFixed),
};
const merged = rows('S5-heldout-cases.json');
const out = (r) => r.outIn30;
const wait = {
  cases: merged.length,
  app: score(merged, (r) => r.verdict === 'Wait', out),
  'plain rule: every merged fix': score(merged, () => true, out),
  'plain rule: the project releases at least once a month (median gap 30 days or less)': score(merged, (r) => (r.medianDays ?? 999) <= 30, out),
};
const summary = { readFrom: ['S5-S4-heldout-cases.json', 'S5-heldout-cases.json'], workAround, wait };
writeFileSync(join(dir, 'S8-baseline-summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 1));
