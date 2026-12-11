// The headline study numbers, worked out from the rows of S4 (the first 370 work items, the cap of each project) and S7
// (a random 300 of the 1,541 work items the cap left out). Used by the write-up's derivation, the impact chart and the
// rule 49 test, so every file gives the same numbers.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../../../docs/reports/out-for-delivery/studies/', import.meta.url));
const json = (f) => JSON.parse(readFileSync(dir + f, 'utf8'));
const days = (a, b) => (new Date(b) - new Date(a)) / 86_400_000;

export function headline() {
  const s4 = json('S4-cases.json'), s7 = json('S7-leftout-cases.json');
  const sum7 = json('S7-leftout-summary.json');
  const pick = (d, study) => d.rows.filter((r) => r.arrivedWhileOpen).map((r) => ({
    key: r.jira.split('/').pop(), jira: r.jira, upstream: r.upstream, study, since: r.installableAt.slice(0, 10),
    silent: r.stillWaiting, days: Math.round(days(r.installableAt, d.readAt) * 10) / 10, readAt: d.readAt,
  }));
  const arrived = [...pick(s4, 'S4'), ...pick(s7, 'S7')];
  const silentRows = arrived.filter((r) => r.silent).sort((a, b) => b.days - a.days);
  const ds = silentRows.map((r) => r.days).sort((a, b) => a - b);
  const median = ds.length % 2 ? ds[(ds.length - 1) / 2] : Math.round(((ds[ds.length / 2 - 1] + ds[ds.length / 2]) / 2) * 10) / 10;
  const a4 = arrived.filter((r) => r.study === 'S4').length, a7 = arrived.length - a4;
  const left = sum7.leftOutByTheCap;
  // a project is its key prefix on its site; S7 reads only projects S4 also read
  const proj = (r) => `${new URL(r.jira).host}/${r.jira.split('/').pop().replace(/-\d+$/, '')}`;
  const projects = new Set([...s4.rows, ...s7.rows].map(proj)).size;
  const projectsWithArrival = new Set(arrived.map((r) => proj(r))).size;
  return {
    population: s4.rows.length + left, firstRead: s4.rows.length, leftOut: left, sample: s7.rows.length,
    read: s4.rows.length + s7.rows.length, arrivedFirst: a4, arrivedSample: a7, arrived: arrived.length,
    likely: Math.round(a4 + (a7 * left) / s7.rows.length), silent: silentRows.length, median, silentRows, projects, projectsWithArrival,
  };
}
