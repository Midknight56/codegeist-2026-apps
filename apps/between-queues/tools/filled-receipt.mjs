// Round 42: joins the filled button counts the two picture tools wrote (<out>/stills and <out>/gallery
// filled-buttons.json) into docs/reports/between-queues/receipts/filled-buttons.json. The "live" part of that file
// is written by hand from the live pictures, checked by eye, and is kept as it is.
//   node tools/filled-receipt.mjs <out folder>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.resolve(process.argv[2] ?? 'shots');
const receipt = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'docs', 'reports', 'between-queues', 'receipts', 'filled-buttons.json');
const old = fs.existsSync(receipt) ? JSON.parse(fs.readFileSync(receipt, 'utf8')) : {};
const standIn = {};
for (const dir of ['stills', 'gallery']) {
  const f = path.join(out, dir, 'filled-buttons.json');
  if (!fs.existsSync(f)) throw new Error(`no ${f}: run tools/shot.mjs and tools/gallery-shots.mjs first`);
  for (const [n, b] of Object.entries(JSON.parse(fs.readFileSync(f, 'utf8')))) standIn[`${dir}/${n}`] = b;
}
const next = { how: 'Filled buttons on the screen when each stand-in picture was taken, found by a dark fill (tools/shot.mjs, tools/gallery-shots.mjs). The live part is counted by eye from each live picture.', standIn, live: old.live ?? {} };
fs.writeFileSync(receipt, JSON.stringify(next, null, 2) + '\n');
const over = Object.entries(standIn).filter(([, b]) => b.length > 1);
console.log(`${Object.keys(standIn).length} stand-in pictures; more than one filled button: ${over.length ? over.map(([n, b]) => `${n} (${b.join(', ')})`).join('; ') : 'none'}`);
