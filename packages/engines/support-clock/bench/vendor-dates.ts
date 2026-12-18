/**
 * Support Clock's end of support dates against the makers' own published dates.
 *
 * The app reads its dates from a saved copy of the public endoflife.date list (src/fixtures/eol-2026-12-06.json).
 * The right answers here are written by the makers themselves, not by that list and not by us:
 *   Python  https://peps.python.org/api/release-cycle.json         (Python's release team; "end_of_life", a month or a day)
 *   Node.js https://raw.githubusercontent.com/nodejs/Release/main/schedule.json   (Node's release team; "end")
 *   Ubuntu  https://debian.pages.debian.net/distro-info-data/ubuntu.csv   (distro-info-data; "eol", "eol-server")
 *   Debian  https://debian.pages.debian.net/distro-info-data/debian.csv   (distro-info-data; "eol", "eol-lts")
 * Every release in those files that was out by 6 Dec 2026 (the day of the saved list) and has an end date there is typed
 * into the app as a person would ("3.9", "18", "20.04", "11") and run through the app's own evaluate().
 *   matched: the app's end date is the maker's date (to the day, or to the month where the maker gives only a month;
 *            for Ubuntu the "eol" or "eol-server" column, for Debian the "eol" or "eol-lts" column; the file says which)
 *   refused: the app finds no release or no date, so it shows "No date published" and never a wrong day
 *   wrong:   the app shows another date
 * Run from the repo root:  npx vite-node packages/engines/support-clock/bench/vendor-dates.ts <folder with the 4 files> <out.json>
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { evaluate } from '../src/clock';
import type { Component, Product } from '../src/types';

const [folder, out] = process.argv.slice(2);
if (!folder || !out) throw new Error('usage: vendor-dates.ts <folder> <out.json>');
const SAVED = '2026-12-06';
const AS_OF = '2026-12-18';
const saved = JSON.parse(readFileSync(new URL('../src/fixtures/eol-2026-12-06.json', import.meta.url), 'utf8'));
const products: Record<string, Product> = saved.products;
const files = { python: 'release-cycle.json', node: 'schedule.json', ubuntu: 'ubuntu.csv', debian: 'debian.csv' };
const sha = Object.fromEntries(Object.entries(files).map(([k, f]) => [k, createHash('sha256').update(readFileSync(join(folder, f))).digest('hex')]));
const csv = (f: string) => {
  const [head, ...rows] = readFileSync(join(folder, f), 'utf8').trim().split(/\r?\n/);
  const cols = head.split(',');
  return rows.map((r) => Object.fromEntries(r.split(',').map((v, i) => [cols[i], v])));
};

interface Case { maker: string; product: string; typed: string; makerDates: string[]; column: string }
const cases: Case[] = [];
for (const [v, r] of Object.entries<any>(JSON.parse(readFileSync(join(folder, files.python), 'utf8')))) {
  if (r.first_release && r.first_release <= SAVED && r.end_of_life) cases.push({ maker: 'Python release team', product: 'python', typed: v, makerDates: [r.end_of_life], column: 'end_of_life' });
}
for (const [v, r] of Object.entries<any>(JSON.parse(readFileSync(join(folder, files.node), 'utf8')))) {
  if (r.start && r.start <= SAVED && r.end) cases.push({ maker: 'Node.js release team', product: 'nodejs', typed: v.replace(/^v/, ''), makerDates: [r.end], column: 'end' });
}
for (const r of csv(files.ubuntu)) {
  if (r.release && r.release <= SAVED && r.eol) cases.push({ maker: 'distro-info-data (Ubuntu)', product: 'ubuntu', typed: r.version.replace(/ LTS$/, ''), makerDates: [r.eol, r['eol-server']].filter(Boolean), column: 'eol or eol-server' });
}
for (const r of csv(files.debian)) {
  if (r.version && r.release && r.release <= SAVED && r.eol) cases.push({ maker: 'distro-info-data (Debian)', product: 'debian', typed: r.version, makerDates: [r.eol, r['eol-lts']].filter(Boolean), column: 'eol or eol-lts' });
}

const rows = cases.map((c) => {
  const product = products[c.product];
  const component: Component = { id: `${c.product}-${c.typed}`, name: c.product, product: c.product, version: c.typed, matters: 'normal' };
  const item = evaluate(component, product, AS_OF);
  const app = item.end.date;
  const hit = app ? c.makerDates.find((m) => app.slice(0, m.length) === m) : undefined;
  const result = !product || !app ? 'refused' : hit ? 'matched' : 'wrong';
  return { ...c, release: item.release?.name ?? null, appDate: app, appLabel: item.label, matchedOn: hit ?? null, result };
});
const count = (k: string) => rows.filter((r) => r.result === k).length;
const summary = { total: rows.length, matched: count('matched'), refused: count('refused'), wrong: count('wrong') };
const byMaker = Object.fromEntries([...new Set(rows.map((r) => r.maker))].map((m) => {
  const mine = rows.filter((r) => r.maker === m);
  return [m, { total: mine.length, matched: mine.filter((r) => r.result === 'matched').length, refused: mine.filter((r) => r.result === 'refused').length, wrong: mine.filter((r) => r.result === 'wrong').length }];
}));
writeFileSync(out, JSON.stringify({ readOn: new Date().toISOString().slice(0, 10), savedList: SAVED, asOf: AS_OF, sources: files, sha256: sha, summary, byMaker, rows }, null, 2) + '\n');
console.log(JSON.stringify(summary), JSON.stringify(byMaker));
for (const r of rows.filter((x) => x.result !== 'matched')) console.log(r.result, r.product, r.typed, 'maker', r.makerDates.join('|'), 'app', r.appDate, r.release);
