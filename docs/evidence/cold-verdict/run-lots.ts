/**
 * The same lot of three shipments, as three tools answer it, built from the real household fridge logs.
 *
 * The 93 logs (figshare 10.6084/m9.figshare.4135554.v1, see REAL-DATA.md section 3) are single trips. Here the logs that
 * are inside the label's allowance when judged alone are laid end to end, three at a time from three different fridges, as three shipments of one lot
 * (each starts an hour after the last one ended; no reading is changed, only the dates are moved on). The rule is the
 * one used in run-logs.ts: a refrigerated antibody's US label, 2 to 8 degrees, 7 days in all up to 30 degrees, no
 * freezing.
 *
 *   alarm    what a plain logger alarm says: any reading outside 2 to 8 raises it
 *   alone    each shipment judged on its own against the label (a logger or a QMS that holds the limit, one trip at a time)
 *   lot      the three together, the way Cold Verdict adds them
 *
 * Run from the repo root:
 *   npx esbuild docs/evidence/cold-verdict/run-lots.ts --bundle --platform=node --format=esm --target=node20 --outfile=docs/evidence/cold-verdict/.run-lots.mjs
 *   node docs/evidence/cold-verdict/.run-lots.mjs <folder of fridge csv files> [--json out.json]
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { judge, judgeLot, readLogger, type Profile } from '../../../packages/engines/cold-verdict/src';

const dir = process.argv[2];
const antibody: Profile = {
  acceptedBy: 'the script', version: 1, discard: null, product: 'Refrigerated antibody', kind: 'biologic', labelRange: { min: 2, max: 8 }, source: 'US label, storage and handling',
  bands: [
    { id: 'frozen', name: 'at or below 0', lo: null, loIncl: false, hi: 0, hiIncl: true, hours: null, notAllowed: true },
    { id: 'room', name: 'above 8 and up to 30', lo: 8, loIncl: false, hi: 30, hiIncl: true, hours: 168 },
    { id: 'hot', name: 'above 30', lo: 30, loIncl: false, hi: null, hiIncl: false, hours: null, notAllowed: true },
  ],
};
type Read = { ok: true; readings: { t: number; temp: number }[] };
const files = readdirSync(dir).filter((f) => f.endsWith('.csv')).sort();
const alone: { f: string; read: Read; hoursAbove8: number }[] = [];
for (const f of files) {
  const read = readLogger(readFileSync(join(dir, f), 'utf8'));
  if (!read.ok) continue;
  const j = judge({ read, profile: antibody });
  if (j.verdict.verdict !== 'release') continue;
  alone.push({ f, read: read as unknown as Read, hoursAbove8: j.analysis ? Object.values(j.analysis.hoursByBand).reduce((a, b) => a + b, 0) : 0 });
}
const lots: { files: string[]; alarm: string; alone: string[]; lot: string; hoursAdded: number }[] = [];
// three shipments of one lot come from three different fridges (the three sensors of one fridge run at the same time)
const byFridge = new Map<string, typeof alone>();
for (const x of alone) byFridge.set(x.f.slice(0, 9), [...(byFridge.get(x.f.slice(0, 9)) ?? []), x]);
const groups: (typeof alone)[] = [];
for (;;) {
  const ranked = [...byFridge.values()].filter((v) => v.length).sort((a, b) => b.length - a.length || a[0].f.localeCompare(b[0].f));
  if (ranked.length < 3) break;
  groups.push(ranked.slice(0, 3).map((v) => v.shift()!));
}
for (const three of groups) {
  let next = three[0].read.readings[0].t;
  const shifted = three.map((x) => {
    const first = x.read.readings[0].t;
    const readings = x.read.readings.map((r) => ({ t: r.t - first + next, temp: r.temp }));
    next = readings[readings.length - 1].t + 3_600_000;
    return { ...(x.read as object), readings } as unknown as Parameters<typeof judge>[0]['read'];
  });
  const res = judgeLot(antibody, shifted.map((read, k) => ({ id: `S-${k + 1}`, fingerprint: three[k].f, read })));
  const last = res.tickets[res.tickets.length - 1];
  const raised = three.filter((x) => x.read.readings.some((r) => r.temp < 2 || r.temp > 8)).length;
  lots.push({
    files: three.map((x) => x.f),
    alarm: `${raised} of 3 raised an alarm`,
    alone: three.map(() => 'release'),
    lot: `${last.verdict.verdict} ${last.verdict.ruleLabel}: ${last.verdict.words}`,
    hoursAdded: Number(three.reduce((a, x) => a + x.hoursAbove8, 0).toFixed(1)),
  });
}
const held = lots.filter((l) => l.lot.startsWith('hold'));
console.log(`Logs judged alone as Release: ${alone.length} of ${files.length}`);
console.log(`Lots of three made from them: ${lots.length}`);
console.log(`Every shipment released alone, and the lot: held ${held.length}, released ${lots.length - held.length}`);
console.log(`Lots where all 3 shipments raised an alarm, all 3 are inside the label alone, and the lot is held: ${held.filter((l) => l.alarm.startsWith('3')).length}`);
for (const l of held) console.log(`  ${l.files.map((f) => f.replace('fridge-', '').replace('.csv', '')).join(' + ')} | ${l.alarm} | hours added ${l.hoursAdded} | ${l.lot}`);
const i = process.argv.indexOf('--json');
if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify({ files: files.length, releasedAlone: alone.length, lots }, null, 1) + '\n');
