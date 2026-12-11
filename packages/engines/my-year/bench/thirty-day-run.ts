/**
 * A real 30 days from Apache's public Jira, picked by a rule and printed with no name, title or work item number. The 30 days are
 * 16 November to 15 December 2025. A draft written from memory is taken as one that has only the last 7 days (9 to 15 December).
 * People: those who finished 8 or more items in the 30 days, 5 or more of them sized (same sizing code as the app). The pick is the
 * middle of the order by number finished. Also printed: the median of the same count over all of them.
 *
 * Run: npx vite-node packages/engines/my-year/bench/thirty-day-run.ts -- <folder of downloaded pages> [out.json]
 */
import { writeFileSync } from 'node:fs';
import { readYears } from './apache-years';

const args = process.argv.slice(2).filter((a) => a !== '--');
const folder = args[0];
const out = args[1];
const WINDOW = { start: '2025-11-16', end: '2025-12-15' };
const LAST_WEEK = '2025-12-09';
const LARGEST = 5;

const { years } = await readYears(folder);
const rows = years
  .map((y) => {
    const done = y.ledger.items.filter((i) => i.kinds.includes('finished') && i.date >= WINDOW.start && i.date <= WINDOW.end);
    const largest = done.filter((i) => i.sizeKnown).sort((a, b) => b.size - a.size || a.id.localeCompare(b.id)).slice(0, LARGEST);
    return { done, largest, sized: done.filter((i) => i.sizeKnown).length };
  })
  .filter((r) => r.done.length >= 8 && r.sized >= LARGEST)
  .sort((a, b) => a.done.length - b.done.length);
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const measure = (r: (typeof rows)[number]) => ({
  finished: r.done.length,
  closedInLastWeek: r.done.filter((i) => i.date >= LAST_WEEK).length,
  largestMissingFromLastWeekDraft: r.largest.filter((i) => i.date < LAST_WEEK).length,
  largestDays: r.largest.map((i) => Math.round(i.size)),
});
const pick = rows[Math.floor(rows.length / 2)];
const result = {
  window: WINDOW,
  lastWeekFrom: LAST_WEEK,
  people: rows.length,
  middle: measure(pick),
  median: {
    finished: median(rows.map((r) => r.done.length)),
    closedInLastWeek: median(rows.map((r) => measure(r).closedInLastWeek)),
    largestMissingFromLastWeekDraft: median(rows.map((r) => measure(r).largestMissingFromLastWeekDraft)),
  },
  withAtLeastOneLargestMissing: rows.filter((r) => measure(r).largestMissingFromLastWeekDraft >= 1).length,
};
console.log(JSON.stringify(result, null, 2));
if (out) writeFileSync(out, JSON.stringify(result, null, 2));
