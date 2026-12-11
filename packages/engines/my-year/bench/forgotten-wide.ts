/**
 * The forgotten work diff on many real years: for each person who finished at least 20 items in 2025 in fifteen public Apache projects,
 * the app's own code picks their ten largest, and then: how many of the ten were closed more than six weeks before a review due on
 * 15 December, and how many before July. Only totals are printed, never a name.
 *
 * Run: npx vite-node packages/engines/my-year/bench/forgotten-wide.ts -- <folder of pages from apache-years.ts>
 */
import { forgottenWork } from '../src/forgotten';
import { readYears } from './apache-years';

const SIX_WEEKS_BEFORE = '2025-11-03';
const folder = process.argv[process.argv.length - 1];
const { years, itemsRead } = await readYears(folder);
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

const rows: { finished: number; old: number; firstHalf: number; held: boolean }[] = [];
for (const year of years) {
  const finished = year.ledger.items.filter((i) => i.kinds.includes('finished')).length;
  if (finished < 20) continue;
  const ten = forgottenWork(year.ledger, new Set()).largest.map((x) => x.item);
  if (ten.length < 10) continue;
  rows.push({ finished, old: ten.filter((i) => i.date < SIX_WEEKS_BEFORE).length, firstHalf: ten.filter((i) => i.date < '2025-07-01').length, held: year.ledger.sizeMode === 'held' });
}
const share = (xs: number[]) => Math.round((100 * xs.reduce((a, b) => a + b, 0)) / (xs.length * 10));
console.log(JSON.stringify({
  projects: 15, itemsRead, peopleWith10OrMoreFinished: years.length, peopleWith20OrMore: rows.length,
  closedMoreThanSixWeeksBefore: { medianOfTen: median(rows.map((r) => r.old)), shareOfAll: share(rows.map((r) => r.old)), peopleWithFiveOrMore: rows.filter((r) => r.old >= 5).length },
  closedBeforeJuly: { medianOfTen: median(rows.map((r) => r.firstHalf)), shareOfAll: share(rows.map((r) => r.firstHalf)), peopleWithFiveOrMore: rows.filter((r) => r.firstHalf >= 5).length },
  finishedMedian: median(rows.map((r) => r.finished)),
}, null, 1));
