// Runs Fair Count's own rules on public bug trackers (the Apache Software Foundation's Jira, open to anyone, read only),
// to see how often the release with the most tickets of a kind is not the one that has more than its share.
// The counts it reads are saved in the engine's fixtures (apache-tables.json), so the figure can be checked offline.
// Rows: "affects version". Columns: component. Usage: npx vite-node apps/fair-count/tools/real-data-check.ts [--once]
// --once answers a question about the test itself: a bug that names several versions counts in each, so rows share
// tickets. With each bug counted only in the earliest version it names, how much of the result is left? It writes its
// own file and leaves the saved tables alone.
import { writeFileSync } from 'node:fs';
import { analyse, blame, buildTable, type Ticket } from '@cg/engine-fair-count';

const ONCE = process.argv.includes('--once');
const PROJECTS = ['KAFKA', 'SPARK', 'FLINK', 'HBASE', 'HIVE'];
const YEARS = 4;
const PAGE = 1000;
const MAX = 5000;

const out: unknown[] = [];
const tables: Record<string, unknown> = {}; // only counts: version against component, no ticket, no name of a person
for (const project of PROJECTS) {
  const jql = `project = ${project} AND issuetype = Bug AND affectedVersion is not EMPTY AND component is not EMPTY AND created >= "2022-12-08" AND created < "2026-12-08" ORDER BY created DESC`;
  const issues: any[] = [];
  let total = 0;
  for (let startAt = 0; startAt < MAX; startAt += PAGE) {
    const url = `https://issues.apache.org/jira/rest/api/2/search?jql=${encodeURIComponent(jql)}&fields=versions,components&startAt=${startAt}&maxResults=${PAGE}`;
    const res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'public-data-check' } });
    if (!res.ok) throw new Error(`${project}: ${res.status}`);
    const body: any = await res.json();
    total = body.total;
    issues.push(...body.issues);
    if (issues.length >= total || !body.issues.length) break;
    await new Promise((r) => setTimeout(r, 1500));
  }
  const versions = (i: any): string[] => (i.fields.versions ?? []).map((v: any) => v.name as string).sort((a: string, b: string) => a.localeCompare(b, 'en', { numeric: true }));
  const tickets: Ticket[] = issues.map((i) => ({ key: i.key, rows: ONCE ? versions(i).slice(0, 1) : versions(i), cols: (i.fields.components ?? []).map((c: any) => c.name) }));
  const several = issues.filter((i) => versions(i).length > 1).length;
  // releases with too few tickets say nothing: keep those with at least 50
  const all = buildTable(tickets);
  const rows = all.rows.filter((r) => Object.values(all.counts[r]).reduce((a, b) => a + b, 0) >= 50);
  const table = buildTable(tickets.map((t) => ({ ...t, rows: t.rows.filter((r) => rows.includes(r)) })));
  tables[project] = table;
  const cells = analyse(table);
  const flagged = [...new Set(cells.filter((c) => c.state === 'hot' || c.state === 'only_here').map((c) => c.col))];
  const differ = flagged.filter((col) => { const b = blame(table, col); return b.byCount && b.byShare && b.byCount.row !== b.byShare.row; });
  const example = differ.map((col) => ({ col, ...blame(table, col) })).sort((a, b) => b.byShare!.a - a.byShare!.a)[0];
  out.push({
    project, read: issues.length, namingSeveralVersions: several, releases: table.rows.length, components: table.cols.length,
    componentsWithAReleaseOverItsShare: flagged.length, ofThoseTheCountBlamesAnotherRelease: differ.length,
    example: example ? { component: example.col, countBlames: example.byCount!.row, countTickets: example.byCount!.a, shareBlames: example.byShare!.row, shareTickets: example.byShare!.a, shareOf: example.byShare!.rowTotal, ratio: example.byShare!.ratio === null ? null : Math.round(example.byShare!.ratio * 10) / 10 } : null,
  });
  console.log(JSON.stringify(out.at(-1)));
}
writeFileSync(new URL(`../../../docs/reports/fair-count/real-data${ONCE ? '-once' : ''}.json`, import.meta.url), JSON.stringify({ readOn: new Date().toISOString().slice(0, 10), source: 'issues.apache.org/jira, public', years: YEARS, rows: 'affects version (50 tickets or more)', columns: 'component', projects: out }, null, 2));
if (!ONCE) writeFileSync(new URL('../../../packages/engines/fair-count/src/fixtures/apache-tables.json', import.meta.url), JSON.stringify(tables));
