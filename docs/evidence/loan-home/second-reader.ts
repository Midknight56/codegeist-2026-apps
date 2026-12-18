/**
 * Loan Home's list import against a reader we did not write.
 * The right answers: each record's Object Number and its description (Title, else Object Name, the import's own column
 * order) as Python's own csv module reads the same slice of the Metropolitan Museum of Art open access list (CC0).
 * Make them with:  python -I met_expected.py met-head.csv expected.json   (the script is in this file's header below)
 * Run from the repo root:
 *   npx vite-node docs/evidence/loan-home/second-reader.ts <met-head.csv> <expected.json> <out.json>
 *   matched: the app holds the record with the same number and the same description, word for word
 *   refused: the app did not add the record and said why
 *   wrong:   the app added it with another number or another description, or added a record that is not there
 *
 * met_expected.py:
 *   raw = open(csv_path,'rb').read().decode('utf-8').lstrip('\ufeff'); text = raw[:raw.rstrip().rfind('\n')]
 *   rows = list(csv.reader(io.StringIO(text, newline=''))); head = [h.lower() for h in rows[0]]
 *   number = 'object number'; descriptions = first non empty of 'description','title','object name','name','short description'
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { importObjects, newLoan } from '../../../packages/engines/loan-home/src';

const [csvPath, expectedPath, out] = process.argv.slice(2);
if (!csvPath || !expectedPath || !out) throw new Error('usage: second-reader.ts <met-head.csv> <expected.json> <out.json>');
const raw = readFileSync(csvPath);
const whole = raw.toString('utf8').replace(/^\uFEFF/, '');
const text = whole.slice(0, whole.trimEnd().lastIndexOf('\n'));
const header = text.slice(0, text.indexOf('\n'));
const body = text.slice(text.indexOf('\n') + 1);
const records: string[] = [];
{ let row = '', quoted = false; for (const c of body) { if (c === '"') quoted = !quoted; if (c === '\n' && !quoted) { records.push(row.replace(/\r$/, '')); row = ''; } else row += c; } if (row.trim()) records.push(row.replace(/\r$/, '')); }

let loan = newLoan('A museum', '2026-12-18');
const problems: string[] = [];
for (let i = 0; i < records.length; i += 200) {
  const r = importObjects(loan, [header, ...records.slice(i, i + 200)].join('\n'));
  loan = r.loan; problems.push(...r.problems);
}
const expected: { number: string; description: string }[] = JSON.parse(readFileSync(expectedPath, 'utf8')).rows;
const held = new Map(loan.objects.map((o) => [o.number, o.description]));
const rows = expected.map((e) => {
  if (!held.has(e.number)) return { number: e.number, result: 'refused', app: null };
  const app = held.get(e.number) as string;
  return { number: e.number, result: app === e.description ? 'matched' : 'wrong', app: app === e.description ? undefined : app, expected: app === e.description ? undefined : e.description };
});
const extra = loan.objects.filter((o) => !expected.some((e) => e.number === o.number)).map((o) => ({ number: o.number, result: 'wrong', app: o.description, expected: null }));
const all = [...rows, ...extra];
const count = (k: string) => all.filter((r) => r.result === k).length;
const summary = { total: expected.length, matched: count('matched'), refused: count('refused'), wrong: count('wrong') };
writeFileSync(out, JSON.stringify({
  readOn: new Date().toISOString().slice(0, 10),
  source: 'https://media.githubusercontent.com/media/metmuseum/openaccess/master/MetObjects.csv (first 1,500,001 bytes), CC0',
  sha256: createHash('sha256').update(raw).digest('hex'),
  answersBy: JSON.parse(readFileSync(expectedPath, 'utf8')).reader,
  summary, problems, notMatched: all.filter((r) => r.result !== 'matched'),
}, null, 2) + '\n');
console.log(JSON.stringify(summary), 'problems', problems.length);
for (const r of all.filter((x) => x.result !== 'matched').slice(0, 10)) console.log(JSON.stringify(r).slice(0, 300));
