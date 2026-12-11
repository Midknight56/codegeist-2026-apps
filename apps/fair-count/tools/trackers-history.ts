// What the count would have said at eight earlier counts, for the public cases, from the filing dates of the bugs.
// Writes the small file the app shows as a trend line (apache-history.json) and a note on how early a cell stood
// before the project's next patch. Usage: npx vite-node tools/trackers-history.ts <cache folder with dates> <out folder>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyse, blame, buildTable, EVANS_2001, type Ticket } from '@cg/engine-fair-count';
import { PUBLIC_TABLES } from '../../../packages/engines/fair-count/src/fixtures';

const [cache, out] = process.argv.slice(2);
const MIN = 50;
const endOf = '2026-12-08';
const months = (d: string, n: number) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCMonth(x.getUTCMonth() - n); return x.toISOString().slice(0, 10); };
const dates = [35, 30, 25, 20, 15, 10, 5, 0].map((n) => months(endOf, n));
const nextPatch = (v: string) => { const m = /^(.*?)(\d+)\.(\d+)\.(\d+)$/.exec(v); return m ? `${m[1]}${m[2]}.${m[3]}.${Number(m[4]) + 1}` : null; };

interface Issue { affects: string[]; components: string[]; created: string }
const history: Record<string, Record<string, (number | null)[]>> = {};
const early: { project: string; component: string; release: string; patch: string; patchOn: string; firstOver: string | null; daysBefore: number | null }[] = [];

for (const [project, final] of Object.entries(PUBLIC_TABLES)) {
  const p = JSON.parse(readFileSync(join(cache, `${project}.json`), 'utf8')) as { issues: Issue[]; releasedOn: Record<string, string> };
  const tableAt = (day: string) => {
    const issues = p.issues.filter((i) => i.created <= day && i.affects.length && i.components.length);
    const tickets: Ticket[] = issues.map((i, n) => ({ key: String(n), rows: i.affects, cols: i.components }));
    const all = buildTable(tickets);
    const rows = all.rows.filter((r) => Object.values(all.counts[r]).reduce((a, b) => a + b, 0) >= MIN);
    return buildTable(tickets.map((t) => ({ ...t, rows: t.rows.filter((r) => rows.includes(r)) })));
  };
  const tables = dates.map(tableAt);
  const cellsAt = tables.map((t) => new Map(analyse(t, EVANS_2001).map((c) => [`${c.row}|${c.col}`, c])));
  const kinds = [...new Set(analyse(final, EVANS_2001).filter((c) => c.state === 'hot' || c.state === 'only_here').map((c) => c.col))];
  history[project] = {};
  for (const component of kinds) {
    const b = blame(final, component, EVANS_2001);
    if (!b.byCount || !b.byShare || b.byCount.row === b.byShare.row) continue;
    for (const row of [b.byShare.row, b.byCount.row]) {
      const key = `${row}|${component}`;
      history[project][key] = cellsAt.map((m) => { const c = m.get(key); return c && c.state !== 'too_few' && c.ratio !== null ? Math.round(c.ratio * 10) / 10 : null; });
    }
    const row = b.byShare.row;
    const patch = nextPatch(row);
    const patchOn = patch ? p.releasedOn[patch] : undefined;
    if (!patch || !patchOn) continue;
    const key = `${row}|${component}`;
    const first = dates.find((d, i) => cellsAt[i].get(key)?.state === 'hot' && d < patchOn) ?? null;
    early.push({ project, component, release: row, patch, patchOn, firstOver: first, daysBefore: first ? Math.round((Date.parse(patchOn) - Date.parse(first)) / 86400000) : null });
  }
}
const stood = early.filter((e) => e.firstOver);
const summary = { cases: early.length, stoodBeforePatch: stood.length, medianDaysBefore: stood.map((e) => e.daysBefore!).sort((a, b) => a - b)[Math.floor(stood.length / 2)] ?? null };
console.log(summary);
writeFileSync(join(out, 'apache-history.json'), `${JSON.stringify({ dates, history })}\n`);
writeFileSync(join(out, 'early.json'), `${JSON.stringify({ dates, summary, early })}\n`);
