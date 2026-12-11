// Copies every file the write-up and SOURCES.md point to into docs/submission/out-for-delivery, as .md or .txt, because
// judges see only .md and .txt files in that folder. Run again after a study or a proof changes:
//   node apps/out-for-delivery/scripts/judge-files.mjs
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const rep = join(root, 'docs/reports/out-for-delivery');
const out = join(root, 'docs/submission/out-for-delivery');
const head = (from) => `Copy of ${from} (made by apps/out-for-delivery/scripts/judge-files.mjs).\n\n`;
// The top folder holds only what a judge reads first (the .md files, stills, gallery, listing). The study outputs go in
// studies/, every other raw record in records/, and each `name.txt` in a top .md file is rewritten to that path.
const folderOf = (name) => (!name.endsWith('.txt') ? '' : /^S\d/.test(name) ? 'studies' : 'records');
for (const d of ['studies', 'records']) mkdirSync(join(out, d), { recursive: true });
const copies = [
  ['docs/reports/out-for-delivery/studies/README.md', 'STUDIES.md'],
  ['docs/reports/out-for-delivery/studies/S1-summary.json', 'S1-summary.txt'],
  ['docs/reports/out-for-delivery/studies/S2-summary.json', 'S2-summary.txt'],
  ['docs/reports/out-for-delivery/studies/S1-cases.csv', 'S1-cases.txt'],
  ['docs/reports/out-for-delivery/studies/S2-cases.csv', 'S2-cases.txt'],
  ['docs/reports/out-for-delivery/studies/S3-summary.json', 'S3-summary.txt'],
  ['docs/reports/out-for-delivery/studies/S3-cases.csv', 'S3-cases.txt'],
  ['docs/reports/out-for-delivery/studies/S4-summary.json', 'S4-summary.txt'],
  ['docs/reports/out-for-delivery/studies/S4-cases.csv', 'S4-cases.txt'],
  ['docs/reports/out-for-delivery/studies/S5-summary.json', 'S5-summary.txt'],
  ['docs/reports/out-for-delivery/studies/S5-cases.csv', 'S5-cases.txt'],
  ['docs/reports/out-for-delivery/studies/S5-summary-before-rule-26.json', 'S5-summary-before-rule-26.txt'],
  ['docs/reports/out-for-delivery/studies/S5-heldout-summary.json', 'S5-heldout-summary.txt'],
  ['docs/reports/out-for-delivery/studies/S5-heldout-cases.csv', 'S5-heldout-cases.txt'],
  ['docs/reports/out-for-delivery/studies/S5-summary-tuned-rule-26.json', 'S5-summary-tuned-rule-26.txt'],
  ['docs/reports/out-for-delivery/studies/S5-heldout-summary-tuned-rule-26.json', 'S5-heldout-summary-tuned-rule-26.txt'],
  ['docs/reports/out-for-delivery/studies/S5-summary-before-rule-30.json', 'S5-summary-before-rule-30.txt'],
  ['docs/reports/out-for-delivery/studies/S5-heldout-summary-before-rule-30.json', 'S5-heldout-summary-before-rule-30.txt'],
  ['docs/reports/out-for-delivery/field-on-screens-mobl.json', 'field-on-screens-mobl.txt'],
  ['docs/reports/out-for-delivery/field-hint-mp.json', 'field-hint-mp.txt'],
  ['docs/reports/out-for-delivery/wake-comment-list-mp-7.json', 'wake-comment-list-mp-7.txt'],
  ['docs/reports/out-for-delivery/gitlab-wake-mp-8.json', 'gitlab-wake-mp-8.txt'],
  ['docs/reports/out-for-delivery/aiohttp-13830-transcript.txt', 'aiohttp-13830-transcript.txt'],
  ['docs/reports/out-for-delivery/live-wait-mp-10-11.json', 'live-wait-mp-10-11.txt'],
  ['docs/reports/out-for-delivery/live-wake-mp-11.json', 'live-wake-mp-11.txt'],
  ['docs/reports/out-for-delivery/silent-replay-mp.json', 'silent-replay-mp.txt'],
  ['docs/reports/out-for-delivery/rovo-mcp-handlers-live.json', 'rovo-mcp-handlers-live.txt'],
  ['docs/reports/out-for-delivery/github-rate-limit.json', 'github-rate-limit.txt'],
  ['docs/reports/out-for-delivery/gitlab-advice-mp-12.json', 'gitlab-advice-mp-12.txt'],
  ['docs/reports/out-for-delivery/first-screen-live.json', 'first-screen-live.txt'],
  ['docs/reports/out-for-delivery/workaround-wake-mp-9.json', 'workaround-wake-mp-9.txt'],
  ['docs/reports/out-for-delivery/OWNER-NAME-CHECK.md', 'OWNER-NAME-CHECK.md'],
  ['docs/reports/out-for-delivery/silent-chart-rows.json', 'silent-chart-rows.txt'],
  ['docs/reports/out-for-delivery/studies/S6-summary.json', 'S6-summary.txt'],
  ['docs/reports/out-for-delivery/studies/S7-leftout-summary.json', 'S7-leftout-summary.txt'],
  ['docs/reports/out-for-delivery/studies/S7-leftout-cases.csv', 'S7-leftout-cases.txt'],
  ['docs/reports/out-for-delivery/studies/S8-baseline-summary.json', 'S8-baseline-summary.txt'],
  ['apps/out-for-delivery/server/compare-saved.json', 'saved-read-of-the-comparison.txt'],
  ['apps/out-for-delivery/server/busy-saved.json', 'saved-read-of-the-busy-gadget.txt'],
  ['docs/reports/out-for-delivery/studies/S5-S4-heldout-summary.json', 'S5-S4-heldout-summary.txt'],
  ['docs/reports/out-for-delivery/studies/S5-S4-heldout-cases.csv', 'S5-S4-heldout-cases.txt'],
  ['apps/out-for-delivery/server/gadget-live.json', 'gadget-live.txt'],
  ['docs/reports/out-for-delivery/PROOFS.md', 'PROOFS.md'],
  ['docs/reports/out-for-delivery/RULES-OFF.md', 'RULES-OFF.md'],
  ['docs/reports/out-for-delivery/lock-proof.txt', 'lock-proof.txt'],
  ['docs/reports/out-for-delivery/screens-proof.txt', 'screens-proof.txt'],
  ['docs/reports/out-for-delivery/phase-a/live-page-from-forge.json', 'live-read-of-the-examples.txt'],
  ['apps/out-for-delivery/server/examples-saved.json', 'saved-read-of-the-examples.txt'],
  ['docs/reports/out-for-delivery/selftest-phase-b.json', 'selftest-phase-b.txt'],
  ['docs/reports/out-for-delivery/selftest-phase-c.json', 'selftest-phase-c.txt'],
  ['docs/reports/out-for-delivery/selftest-run-14.json', 'selftest-run-14.txt'],
  ['docs/reports/out-for-delivery/lock-run-14.json', 'lock-run-14.txt'],
];
for (const [from, to] of copies) {
  let text = readFileSync(join(root, from), 'utf8');
  // inside the folder, name the local copies
  if (to === 'STUDIES.md') text = text.replace(/`S1-summary\.json`/g, '`S1-summary.txt`').replace(/`S2-summary\.json`/g, '`S2-summary.txt`')
    .replace(/`S3-summary\.json`/g, '`S3-summary.txt`').replace(/`S3-cases\.json`, `S3-cases\.csv`/g, '`S3-cases.txt`')
    .replace(/`S4-summary\.json`/g, '`S4-summary.txt`').replace(/`S5-summary\.json`/g, '`S5-summary.txt`').replace(/`S5-summary-before-rule-26\.json`/g, '`S5-summary-before-rule-26.txt`').replace(/`S5-cases\.json`, `S5-cases\.csv`/g, '`S5-cases.txt`').replace(/`S4-cases\.json`, `S4-cases\.csv`/g, '`S4-cases.txt`').replace(/`(S5-heldout-summary|S5-summary-tuned-rule-26|S5-heldout-summary-tuned-rule-26|S5-summary-before-rule-30|S5-heldout-summary-before-rule-30)\.json`/g, '`$1.txt`').replace(/`(S5-cases|S5-heldout-cases|S5-S4-heldout-cases)\.csv`/g, '`$1.txt`').replace(/`(S6-summary|S5-S4-heldout-summary|S7-leftout-summary|S8-baseline-summary)\.json`/g, '`$1.txt`').replace(/`S7-leftout-cases\.json`, `S7-leftout-cases\.csv`/g, '`S7-leftout-cases.txt`')
    .replace(/`S1-cases\.json`, `S1-cases\.csv`/g, '`S1-cases.txt`').replace(/`S2-cases\.json`, `S2-cases\.csv`/g, '`S2-cases.txt`');
  if (to === 'PROOFS.md') text = text.replace(/`docs\/reports\/out-for-delivery\/field-on-screens-mobl\.json` \(copy:\s*`field-on-screens-mobl\.txt`\)/g, '`field-on-screens-mobl.txt`').replace(/`apps\/out-for-delivery\/server\/gadget-live\.json` \(copy: `gadget-live\.txt`\)/g, '`gadget-live.txt`').replace(/`docs\/submission\/out-for-delivery\/live-wake-mob-22\.txt`/g, '`live-wake-mob-22.txt`').replace(/selftest-phase-([bc])\.json/g, 'selftest-phase-$1.txt').replace(/`live-page-from-forge\.json`/g, '`live-read-of-the-examples.txt`').replace(/`docs\/reports\/out-for-delivery\/field-hint-mp\.json` \(copy: `field-hint-mp\.txt`\)/g, '`field-hint-mp.txt`').replace(/`docs\/reports\/out-for-delivery\/wake-comment-list-mp-7\.json` \(copy: `wake-comment-list-mp-7\.txt`\)/g, '`wake-comment-list-mp-7.txt`').replace(/`docs\/reports\/out-for-delivery\/gitlab-wake-mp-8\.json` \(copy:\s*`gitlab-wake-mp-8\.txt`\)/g, '`gitlab-wake-mp-8.txt`').replace(/`docs\/reports\/out-for-delivery\/first-screen-live\.json` \(copy:\s*`first-screen-live\.txt`\)/g, '`first-screen-live.txt`').replace(/`docs\/reports\/out-for-delivery\/workaround-wake-mp-9\.json` \(copy:\s*`workaround-wake-mp-9\.txt`\)/g, '`workaround-wake-mp-9.txt`').replace(/`live-wake-mp-11\.json` \(copy: `live-wake-mp-11\.txt`\)/g, '`live-wake-mp-11.txt`');
  writeFileSync(join(out, folderOf(to), to), (to.endsWith('.md') ? `<!-- ${head(from).trim()} -->\n` : head(from)) + text);
  console.log(`${from} -> ${to}`);
}
// raw records written by hand (live reads) move once into their folder
for (const f of readdirSync(out)) if (f.endsWith('.txt')) renameSync(join(out, f), join(out, folderOf(f), f));
const where = new Map();
for (const d of ['studies', 'records']) for (const f of readdirSync(join(out, d))) where.set(f, d);
const fix = (text) => text.replace(/(^|[^\w/.-])`([\w.-]+\.txt)`/g, (m, pre, name) => (where.has(name) ? `${pre}\`${where.get(name)}/${name}\`` : m));
for (const f of [...readdirSync(out).filter((x) => x.endsWith('.md')).map((x) => join(out, x)), join(root, 'apps/out-for-delivery/JUDGES.md')]) {
  const before = readFileSync(f, 'utf8'); const after = fix(before);
  if (after !== before) { writeFileSync(f, after); console.log(`paths fixed in ${f}`); }
}
void rep; void existsSync;
