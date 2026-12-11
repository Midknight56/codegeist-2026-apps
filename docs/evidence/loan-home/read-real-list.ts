/**
 * Runs Loan Home's list import on the first 2,784 rows of the Metropolitan Museum of Art open access list (CC0).
 * Get the rows:  curl -L -r 0-1500000 -o met-head.csv https://media.githubusercontent.com/media/metmuseum/openaccess/master/MetObjects.csv
 * (the first 1,500,001 bytes, SHA-256 is printed below by this script). The last row of the slice is cut, so it is dropped.
 * Run from the repo root:
 *   npx esbuild docs/evidence/loan-home/read-real-list.ts --bundle --platform=node --format=esm --outfile=$TMP/read-real-list.mjs
 *   node $TMP/read-real-list.mjs <met-head.csv>
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { importObjects, newLoan } from '../../../packages/engines/loan-home/src';

const raw = readFileSync(process.argv[2]);
console.log('bytes', raw.length, 'sha256', createHash('sha256').update(raw).digest('hex'));
const whole = raw.toString('utf8').replace(/^\uFEFF/, '');
const text = whole.slice(0, whole.trimEnd().lastIndexOf('\n'));
const header = text.slice(0, text.indexOf('\n'));
const rows = text.slice(text.indexOf('\n') + 1);

// the same rows read one record at a time, counting a record as every line break outside quotes
const records: string[] = [];
{ let row = '', quoted = false; for (const c of rows) { if (c === '"') quoted = !quoted; if (c === '\n' && !quoted) { records.push(row.replace(/\r$/, '')); row = ''; } else row += c; } if (row.trim()) records.push(row); }
const multi = records.filter((r) => r.includes('\n')).length;
console.log(`records: ${records.length}; with a line break inside a cell: ${multi} (${((100 * multi) / records.length).toFixed(1)}%)`);

let loan = newLoan('A museum', '2026-12-09');
let added = 0;
const problems: string[] = [];
let lists = 0;
for (let i = 0; i < records.length; i += 200) {
  const r = importObjects(loan, [header, ...records.slice(i, i + 200)].join('\n'));
  loan = r.loan; added += r.added; problems.push(...r.problems); lists++;
}
console.log(`read in ${lists} lists of up to 200: ${added} objects added, ${problems.length} problems`);
for (const p of problems.slice(0, 5)) console.log('  ', p);
const first = importObjects(newLoan('A museum', '2026-12-09'), [header, ...records.slice(0, 200)].join('\n'));
console.log(`first list of 200 on its own: ${first.added} added`);
