/**
 * Writes the three logger files of the example lot L-2291 (26, 31 and 19 hours, 8 to 15 degrees) and one file that goes out of the
 * range and comes back, into docs/evidence/cold-verdict/live-files, to upload on a live site.
 *   npx esbuild docs/evidence/cold-verdict/write-lot-files.ts --bundle --platform=node --format=esm --target=node20 --outfile=docs/evidence/cold-verdict/.write-lot-files.mjs
 *   node docs/evidence/cold-verdict/.write-lot-files.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSample } from '../../../packages/engines/cold-verdict/src';

const dir = join(import.meta.dirname, 'live-files');
mkdirSync(dir, { recursive: true });
buildSample().tickets.forEach((t, i) => writeFileSync(join(dir, `lot-shipment-${i + 1}.csv`), t.text.endsWith('\n') ? t.text : `${t.text}\n`));
// five degrees, then 3 hours at 12, then back to 5: out of the range and back in the fridge
const rows = ['Date,Time,Temperature C'];
for (let i = 0; i < 24; i++) {
  const m = i * 30;
  const t = (m >= 240 && m < 420) ? 12 : 5;
  rows.push(`2026-04-01,${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 === 0 ? '00' : '30'}:00,${t}`);
}
writeFileSync(join(dir, 'out-and-back.csv'), rows.join('\n') + '\n');
console.log('written to', dir);
