// The same 424 starter tickets through three readings: counts (a chart or Jira's two dimensional gadget), a pivot with percentages
// of each release's own tickets, and Fair Count. Prints what each one points at. Usage: npx vite-node apps/fair-count/tools/pivot-compare.ts
import { analyse, buildTable } from '../../../packages/engines/fair-count/src';
import { sampleTickets } from '../../../packages/engines/fair-count/src/fixtures';

const table = buildTable(sampleTickets());
const cells = analyse(table);
const rows = table.rows;
const kinds = table.cols;
const count = (r: string, k: string) => cells.find((c) => c.row === r && c.col === k)?.a ?? 0;
const total = (r: string) => cells.find((c) => c.row === r)?.rowTotal ?? 0;
console.log(`Tickets: ${rows.reduce((n, r) => n + total(r), 0)} in ${rows.length} releases and ${kinds.length} kinds.`);
console.log('\nCounts, the biggest release per kind (what a chart or the two dimensional gadget points at):');
for (const k of kinds) { const top = [...rows].sort((a, b) => count(b, k) - count(a, k))[0]; console.log(`  ${k}: ${top} (${count(top, k)})`); }
console.log('\nPivot with percentages of each release\'s own tickets, a kind at least twice as common in a release as in the other releases:');
let pivotFlags = 0;
for (const c of cells) {
  if (c.b + c.d === 0) continue;
  const here = c.a / c.rowTotal; const there = c.b / c.otherTotal;
  if (c.a > 0 && there > 0 ? here >= 2 * there : c.a > 0) { pivotFlags++; console.log(`  ${c.row} ${c.col}: ${(here * 100).toFixed(0)}% against ${(there * 100).toFixed(0)}% (${c.a} tickets), Fair Count says: ${c.state}`); }
}
console.log(`  ${pivotFlags} cells to look at by eye.`);
console.log('\nFair Count:');
for (const c of cells.filter((x) => x.state === 'hot' || x.state === 'only_here')) console.log(`  ${c.row} ${c.col}: ratio ${c.ratio?.toFixed(1)}, range ${c.range ? `${c.range.low.toFixed(1)} to ${c.range.high.toFixed(1)}` : 'none'}`);
