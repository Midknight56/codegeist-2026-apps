/**
 * Runs Made By's own gate on the real file list of Space Station 14 (26,523 shipped asset files), with a record that
 * holds exactly the files the game's own licence records name, with no origin (those records do not say how a file was made). Paths only.
 * Run from the repo root:
 *   npx esbuild docs/evidence/made-by/run-gate.ts --bundle --platform=node --format=esm --outfile=$TMP/run-gate.mjs
 *   node $TMP/run-gate.mjs docs/evidence/made-by
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { defaultRules, gate, parseFileList, type Asset, type GameRecord } from '../../../packages/engines/made-by/src';

const dir = process.argv[2];
const all = readFileSync(join(dir, 'ss14-assets.txt'), 'utf8');
const missing = new Set(readFileSync(join(dir, 'ss14-no-record.txt'), 'utf8').split(/\r?\n/).filter(Boolean));

const started = performance.now();
const files = parseFileList(all);
const assets: Asset[] = files.filter((f) => !missing.has(f)).map((f, i) => ({
  id: `a${i}`, name: f, file: f, kind: /\.(ogg|wav|mp3|flac|opus)$/i.test(f) ? 'sound' : 'art', ships: 'ships',
}));
const record: GameRecord = { game: 'Space Station 14', assets, people: [], work: [], rules: { ...defaultRules(), review: { on: false, days: 14 } }, builds: [], disciplineOrder: [] };
const result = gate(record, { name: '7cef1962', files }, '2026-12-08', { from: '2026-01-01', to: '2026-12-08' });
const ms = Math.round(performance.now() - started);

console.log(`files in the build: ${files.length}`);
console.log(`gate: ${result.state === 'red' ? 'STOP' : result.state === 'amber' ? 'CHECK' : 'CLEAR'}`);
for (const r of result.reasons) console.log(`  ${r.text}`);
console.log(`files with no record found by the gate: ${result.unknownFiles.length}`);
console.log(`time: ${ms < 2000 ? 'under 2 seconds' : `${Math.round(ms / 1000)} seconds`}`);
