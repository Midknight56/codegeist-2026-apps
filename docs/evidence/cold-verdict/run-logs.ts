/**
 * Runs Cold Verdict's own reader and rules on real published temperature logs.
 *   1. A hospital plasma freezer, one reading a minute (Zenodo 10.5281/zenodo.22980654, CC BY 4.0), against
 *      21 CFR 640.34: stored at -18 °C or colder, shown by continuous monitoring records.
 *   2. 31 household fridges, three sensors each (figshare 10.6084/m9.figshare.4135554.v1), made into files by
 *      fridges-to-csv.py, against the storage rule of one refrigerated antibody's US label (openFDA): 2 to 8 °C,
 *      7 days in all up to 30 °C, do not freeze.
 * Run from the repo root:
 *   npx esbuild docs/evidence/cold-verdict/run-logs.ts --bundle --platform=node --format=esm --outfile=$TMP/run-logs.mjs
 *   node $TMP/run-logs.mjs <plasma csv> <folder of fridge csv files>
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { judge, readLogger, type Profile } from '../../../packages/engines/cold-verdict/src';

const [plasmaPath, fridgeDir] = process.argv.slice(2);
const base = { acceptedBy: 'the script', version: 1, discard: null };
const plasma: Profile = {
  ...base, product: 'Fresh frozen plasma', kind: 'frozen', labelRange: { min: -100, max: -18 }, source: '21 CFR 640.34',
  bands: [{ id: 'warm', name: 'warmer than -18', lo: -18, loIncl: false, hi: null, hiIncl: false, hours: null, notAllowed: true }],
};
const antibody: Profile = {
  ...base, product: 'Refrigerated antibody', kind: 'biologic', labelRange: { min: 2, max: 8 }, source: 'US label, storage and handling',
  bands: [
    { id: 'frozen', name: 'at or below 0', lo: null, loIncl: false, hi: 0, hiIncl: true, hours: null, notAllowed: true },
    { id: 'room', name: 'above 8 and up to 30', lo: 8, loIncl: false, hi: 30, hiIncl: true, hours: 168 },
    { id: 'hot', name: 'above 30', lo: 30, loIncl: false, hi: null, hiIncl: false, hours: null, notAllowed: true },
  ],
};

const text = readFileSync(plasmaPath, 'utf8');
const asked = readLogger(text);
// the file names no unit, so the reader asks instead of guessing; a person answers Celsius on the column screen, and
// ticks the box that leaves out the rows with a time and no temperature
const p = readLogger(text, { unit: 'C', leaveBlanksOut: true });
if (!p.ok) throw new Error(p.reason);
const pj = judge({ read: p, profile: plasma });
const temps = p.readings.map((r) => r.temp);
console.log('Plasma freezer');
console.log(`  first try, with nothing chosen: ${asked.ok ? 'read' : asked.reason}`);
console.log(`  rows with a time and no temperature, left out by choice: ${p.notes.find((n) => n.includes('no temperature')) ?? 'none'}`);
console.log(`  readings read: ${p.readings.length}, from ${new Date(p.readings[0].t).toISOString().slice(0, 10)} to ${new Date(p.readings.at(-1)!.t).toISOString().slice(0, 10)}`);
console.log(`  warmest ${Math.max(...temps)} °C, coldest ${Math.min(...temps)} °C`);
console.log(`  verdict: ${pj.verdict.headline} (rule ${pj.verdict.ruleNo})`);
console.log(`  time with no readings: ${Math.round(pj.analysis!.noData.minutes)} minutes in ${pj.analysis!.noData.gaps.length} gaps`);

const files = readdirSync(fridgeDir).filter((f) => f.endsWith('.csv')).sort();
const fridges = new Map<string, { below0: boolean; below2: boolean; above8: boolean }>();
const verdicts: Record<string, number> = {};
let unread = 0;
// what a plain 2 to 8 alarm would say, beside what the label's own rule says
let alarm = 0, alarmReleased = 0;
for (const f of files) {
  const read = readLogger(readFileSync(join(fridgeDir, f), 'utf8'));
  if (!read.ok) { unread++; continue; }
  const j = judge({ read, profile: antibody });
  const key = `${j.verdict.verdict}, rule ${j.verdict.ruleNo}`;
  verdicts[key] = (verdicts[key] ?? 0) + 1;
  if (read.readings.some((r) => r.temp < 2 || r.temp > 8)) { alarm++; if (j.verdict.verdict === 'release') alarmReleased++; }
  const id = f.slice(0, 9);
  const s = fridges.get(id) ?? { below0: false, below2: false, above8: false };
  for (const r of read.readings) { if (r.temp <= 0) s.below0 = true; if (r.temp < 2) s.below2 = true; if (r.temp > 8) s.above8 = true; }
  fridges.set(id, s);
}
const all = [...fridges.values()];
console.log('Household fridges');
console.log(`  fridges: ${all.length}, logger files: ${files.length}, files the reader could not read: ${unread}`);
console.log(`  fridges where some sensor reached 0 °C or below: ${all.filter((x) => x.below0).length}`);
console.log(`  fridges where some sensor read under 2 °C: ${all.filter((x) => x.below2).length}`);
console.log(`  fridges where some sensor read over 8 °C: ${all.filter((x) => x.above8).length}`);
console.log(`  fridges that stayed inside 2 to 8 °C at every sensor: ${all.filter((x) => !x.below2 && !x.above8).length}`);
console.log(`  verdicts over the files: ${Object.entries(verdicts).map(([k, n]) => `${k}: ${n}`).join('; ')}`);
console.log(`  files with a reading outside 2 to 8 °C (a plain alarm): ${alarm}; of those, within the label's own allowance: ${alarmReleased}`);
