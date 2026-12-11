// A pivot with percentages and Fair Count, read over the same real bugs of 56 Apache projects (the cache of trackers-fetch.mjs).
// Rows: the versions a bug affects, 50 bugs or more a version. Columns: components. A person reading the pivot would look at a cell where
// the percentage of the release's own bugs is at least twice the percentage in the other releases. Fair Count marks a cell only when the
// rule holds (3 bugs or more, twice the share, a score of 4 or more). Usage: npx vite-node apps/fair-count/tools/pivot-vs-share.ts <cache folder>
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { analyse, buildTable, type Ticket } from '../../../packages/engines/fair-count/src';

const cache = process.argv[2];
interface Issue { key: string; affects: string[]; components: string[] }
const MIN = 50;
let pivot = 0; let pivotSmall = 0; let share = 0; let projects = 0; let cellsRead = 0;
const smallBy = (n: number) => n <= 2;
for (const file of readdirSync(cache).filter((f) => f.endsWith('.json')).sort()) {
  const p = JSON.parse(readFileSync(join(cache, file), 'utf8')) as { issues: Issue[] };
  const tickets: Ticket[] = p.issues.filter((i) => i.affects.length && i.components.length).map((i) => ({ key: i.key, rows: i.affects, cols: i.components }));
  const all = buildTable(tickets);
  const rows = all.rows.filter((r) => Object.values(all.counts[r]).reduce((a, b) => a + b, 0) >= MIN);
  if (rows.length < 2) continue;
  projects++;
  const t = buildTable(tickets.map((x) => ({ ...x, rows: x.rows.filter((r) => rows.includes(r)) })).filter((x) => x.rows.length));
  for (const c of analyse(t)) {
    if (!rows.includes(c.row)) continue;
    cellsRead++;
    const here = c.a / c.rowTotal; const there = c.otherTotal ? c.b / c.otherTotal : 0;
    const pivotLooks = c.a > 0 && (there === 0 || here >= 2 * there);
    if (pivotLooks) { pivot++; if (smallBy(c.a)) pivotSmall++; }
    if (c.state === 'hot' || c.state === 'only_here') share++;
  }
}
console.log(`${projects} projects with two releases of ${MIN} bugs or more, ${cellsRead} cells (a release and a component).`);
console.log(`A percentage pivot, read for a kind at least twice as common in a release as in the others: ${pivot} cells to look at, ${pivotSmall} of them with only 1 or 2 bugs.`);
console.log(`Fair Count marks ${share} cells above their fair share.`);
