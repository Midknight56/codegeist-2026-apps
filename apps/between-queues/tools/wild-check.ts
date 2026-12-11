// Run the app's own rule reader (dropsEmpty) on the JQL lines found in public code.
// Input: rules-in-the-wild-jql.json (lines that read as JQL, one per distinct text). For each line, the JQL is cut out
// of its quotes or after a jql=/--jql marker, template holes ({0}, $VAR, <PROJECT>) become a plain word, and the
// first piece that parses and names the field is read. SQL lines are left out by name.
//   node wild-check.mjs <rules-in-the-wild-jql.json> <out.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { dropsEmpty, parseJql, dropOrder } from '@cg/engine-between-queues';

const [src, out] = process.argv.slice(2);
const d = JSON.parse(readFileSync(src, 'utf8'));
const SQL = /\bSELECT\b|\bWHERE\b|@Query|IS NOT NULL|\bLIMIT\b|\bUPDATE\b\s+\w+\s+SET\b/i;
// each template hole gets its own word, so two different holes never read as the same value
const holes = (t: string) => {
  let n = 0;
  const w = () => `X${++n}`;
  return t.replace(/\{\{[^}]*\}\}/g, w).replace(/\$\{[^}]*\}/g, w).replace(/\{[^}]*\}/g, w).replace(/\$\w+/g, w).replace(/<[^>]*>/g, w).replace(/%s/g, w).replace(/\\[rn]/g, ' ').replace(/\\"/g, '"');
};
const URL_PARAM = /\w\[\w+\]\s*=/;
function pieces(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/"((?:[^"\\]|\\.){10,})"|'((?:[^'\\]|\\.){10,})'|`([^`]{10,})`/g)) out.push(m[1] ?? m[2] ?? m[3]);
  const mk = /(?:jql\s*[=:]|--jql|\s-q\s|filter\s*=|JQL:)\s*(.*)$/i.exec(text);
  if (mk) out.push(mk[1].replace(/^["'`]/, '').replace(/["'`,;)\\]*$/, ''));
  out.push(text.replace(/^[^A-Za-z(]*/, '').replace(/["'`,;\\]*$/, ''));
  return out.map(holes);
}
const results: any[] = [];
for (const r of d.rules) {
  if (SQL.test(r.text)) { results.push({ ...r, verdict: 'not JQL (SQL)' }); continue; }
  if (URL_PARAM.test(r.text)) { results.push({ ...r, verdict: 'not JQL (web address)' }); continue; }
  let read: { jql: string; res: ReturnType<typeof dropsEmpty> } | null = null;
  let why = '';
  for (const p of pieces(r.text)) {
    const parsed = parseJql(dropOrder(p));
    if (!parsed.ok) { why = parsed.reason; continue; }
    if (!new RegExp(`\\b${r.field === 'fixVersion' ? 'fix ?versions?' : r.field === 'labels' ? 'labels?' : r.field === 'component' ? 'components?' : r.field}\\b`, 'i').test(p)) continue;
    read = { jql: p, res: dropsEmpty(p) };
    break;
  }
  if (!read) { results.push({ ...r, verdict: 'could not read', why }); continue; }
  if (!read.res.ok) { results.push({ ...r, jql: read.jql, verdict: 'could not read', why: read.res.reason }); continue; }
  const f = r.field === 'fixVersion' ? /fix ?versions?/i : new RegExp(`^${r.field}`, 'i');
  const drops = read.res.fields.filter((x) => f.test(x));
  results.push({ ...r, jql: read.jql, verdict: drops.length ? 'drops empty' : 'no loss to empty', fields: read.res.fields });
}
const by: Record<string, Record<string, number>> = {};
for (const x of results) { by[x.field] ??= {}; by[x.field][x.verdict] = (by[x.field][x.verdict] ?? 0) + 1; }
writeFileSync(out, JSON.stringify({ from: src, summary: by, results }, null, 1));
console.log(JSON.stringify(by, null, 1));
