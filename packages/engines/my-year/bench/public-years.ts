/**
 * Real years, from a public work tracker: Apache's Jira, read with no sign in. For each person who finished at least 20 items in 2025 in
 * the projects below, the app's own ledger code sizes their work, and its own code picks their ten largest. Then: how many of those ten
 * were closed more than six weeks before a review due on 15 December, and how many before July. Only totals are printed, never a name.
 *
 * Run: npx vite-node packages/engines/my-year/bench/public-years.ts -- <folder to keep the downloaded pages in>
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildLedger } from '../src/ledger';
import { forgottenWork } from '../src/forgotten';
import type { History, SearchIssue } from '../src/jql';

const SITE = 'https://issues.apache.org/jira/rest/api/2';
const PROJECTS = ['KAFKA', 'FLINK', 'HIVE', 'HBASE'];
const PERIOD = { start: '2025-01-01', end: '2025-12-15' };
const AT_LEAST = 20;
const SIX_WEEKS_BEFORE = '2025-11-03';

const keep = process.argv[process.argv.length - 1];
if (!keep || keep.endsWith('.ts')) throw new Error('Name a folder to keep the downloaded pages in');
mkdirSync(keep, { recursive: true });

async function get(path: string, file: string): Promise<any> {
  const at = join(keep, file);
  if (existsSync(at)) return JSON.parse(readFileSync(at, 'utf8'));
  for (let tries = 0; ; tries++) {
    const r = await fetch(SITE + path, { headers: { Accept: 'application/json', 'User-Agent': 'work-ledger-bench' } });
    if (r.ok) {
      const body = await r.text();
      writeFileSync(at, body);
      await new Promise((done) => setTimeout(done, 1000));
      return JSON.parse(body);
    }
    if (tries >= 4) throw new Error(`HTTP ${r.status} for ${path}`);
    await new Promise((done) => setTimeout(done, 15000 * (tries + 1)));
  }
}

const statuses: any[] = await get('/status', 'status.json');
const inCategory = (key: string) => [...new Set(statuses.filter((s) => s.statusCategory?.key === key).map((s) => s.name as string))];

const issues: SearchIssue[] = [];
const histories: Record<string, History[]> = {};
for (const project of PROJECTS) {
  const jql = encodeURIComponent(`project = ${project} AND resolution = Fixed AND resolved >= "${PERIOD.start}" AND resolved <= "${PERIOD.end}" AND assignee is not EMPTY ORDER BY key ASC`);
  for (let start = 0; ; start += 100) {
    const page = await get(`/search?jql=${jql}&startAt=${start}&maxResults=100&fields=summary,created,resolutiondate,status,assignee,reporter,issuetype&expand=changelog`, `${project}-${start}.json`);
    for (const x of page.issues) {
      issues.push({
        id: x.id, key: x.key, summary: x.fields.summary, created: x.fields.created, resolved: x.fields.resolutiondate?.slice(0, 10) ?? null,
        status: x.fields.status.name, assignee: x.fields.assignee?.name ?? null, reporter: x.fields.reporter?.name ?? null, project, type: x.fields.issuetype.name, storyPoints: null,
      });
      histories[x.id] = (x.changelog?.histories ?? []).map((h: any) => ({ created: h.created, author: h.author?.name ?? '', items: h.items }));
    }
    if (start + page.issues.length >= page.total || page.issues.length === 0) break;
  }
}

const people = new Map<string, SearchIssue[]>();
for (const i of issues) people.set(i.assignee!, [...(people.get(i.assignee!) ?? []), i]);

const old: number[] = [];
const firstHalf: number[] = [];
let measuredByDaysHeld = 0;
/** One row per person, with nothing in it that says who: counts, months and days only. */
const years: { finished: number; recent: number; ten: { month: number; days: number; recent: boolean }[]; held: boolean }[] = [];
for (const [person, finished] of people) {
  if (finished.length < AT_LEAST) continue;
  const mine = Object.fromEntries(finished.map((i) => [i.id, histories[i.id]]));
  const ledger = buildLedger({
    person, period: PERIOD, inProgressStatuses: inCategory('indeterminate'), doneStatuses: inCategory('done'),
    finished, given: [], reported: [], touched: [], histories: mine, commentDates: {}, worklogs: {}, pagesWritten: [], pagesImproved: [],
  });
  const ten = forgottenWork(ledger, new Set()).largest.map((x) => x.item);
  if (ten.length < 10) continue;
  if (ledger.sizeMode === 'held') measuredByDaysHeld++;
  old.push(ten.filter((i) => i.date < SIX_WEEKS_BEFORE).length);
  firstHalf.push(ten.filter((i) => i.date < '2025-07-01').length);
  const done = ledger.items.filter((i) => i.kinds.includes('finished'));
  years.push({ finished: done.length, recent: done.filter((i) => i.date >= SIX_WEEKS_BEFORE).length, ten: ten.map((i) => ({ month: Number(i.date.slice(5, 7)), days: Math.round(i.size), recent: i.date >= SIX_WEEKS_BEFORE })), held: ledger.sizeMode === 'held' });
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const share = (xs: number[]) => Math.round((100 * xs.reduce((a, b) => a + b, 0)) / (xs.length * 10));
// The middle year by the number of things finished, chosen by that rule alone so it is not a hand picked case.
const ordered = [...years].filter((y) => !y.held).sort((a, b) => a.finished - b.finished);
const one = ordered[Math.floor(ordered.length / 2)];
console.log(JSON.stringify({ oneYear: { finished: one.finished, closedInTheLastSixWeeks: one.recent, ofTheTenLargestInTheLastSixWeeks: one.ten.filter((t) => t.recent).length, largestDays: one.ten[0].days, largestMonth: one.ten[0].month, largestFirstAsMonthAndDays: one.ten.map((t) => [t.month, t.days]) } }));
console.log(JSON.stringify({
  projects: PROJECTS, period: PERIOD, itemsRead: issues.length, people: old.length, sizedByDaysHeld: measuredByDaysHeld,
  closedMoreThanSixWeeksBefore: { medianOfTen: median(old), shareOfAll: share(old), peopleWithFiveOrMore: old.filter((n) => n >= 5).length },
  closedBeforeJuly: { medianOfTen: median(firstHalf), shareOfAll: share(firstHalf), peopleWithFiveOrMore: firstHalf.filter((n) => n >= 5).length },
}, null, 1));
