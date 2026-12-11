/**
 * Three real years from Apache's public Jira, picked by a rule and printed with no name, title or work item number: of the people with 20
 * or more finished items in 2025 and 10 or more sized ones, the ones at the quarter, the middle and three quarters of the order by number
 * of things finished. The ledger and the sizes come from the app's own code (apache-years.ts).
 *
 * Run: npx vite-node packages/engines/my-year/bench/three-real-years.ts -- <folder of downloaded pages> [out.json]
 */
import { writeFileSync } from 'node:fs';
import { readYears, PERIOD } from './apache-years';

const args = process.argv.slice(2).filter((a) => a !== '--');
const folder = args[0];
const out = args[1];
const SIX_WEEKS_BEFORE = '2025-11-03';
const MONTHS = ['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12'];

const { years } = await readYears(folder);
const eligible = years
  .map((y) => ({ y, done: y.ledger.items.filter((i) => i.kinds.includes('finished')) }))
  .filter(({ done }) => done.length >= 20 && done.filter((i) => i.sizeKnown).length >= 10)
  .sort((a, b) => a.done.length - b.done.length || a.y.person.localeCompare(b.y.person));
const at = (q: number) => eligible[Math.min(eligible.length - 1, Math.floor(eligible.length * q))];
const picks = [['quarter', at(0.25)], ['middle', at(0.5)], ['three quarters', at(0.75)]] as const;

const result = picks.map(([label, { done }]) => {
  const largest = done.filter((i) => i.sizeKnown).sort((a, b) => b.size - a.size || a.id.localeCompare(b.id)).slice(0, 10);
  return {
    pick: label,
    finished: done.length,
    byMonth: MONTHS.map((m) => done.filter((i) => i.date.startsWith(m)).length),
    closedInLastSixWeeks: done.filter((i) => i.date >= SIX_WEEKS_BEFORE).length,
    ofTenLargestInLastSixWeeks: largest.filter((i) => i.date >= SIX_WEEKS_BEFORE).length,
    ofTenLargestBeforeJuly: largest.filter((i) => i.date < '2025-07-01').length,
    tenLargest: largest.map((i) => ({ month: i.date.slice(0, 7), days: Math.round(i.size), lastSixWeeks: i.date >= SIX_WEEKS_BEFORE })),
  };
});
console.log(JSON.stringify({ period: PERIOD, eligiblePeople: eligible.length, years: result }, null, 2));
if (out) writeFileSync(out, JSON.stringify({ period: PERIOD, eligiblePeople: eligible.length, years: result }, null, 2));
