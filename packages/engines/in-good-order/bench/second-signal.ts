// A second blur signal that was tried and NOT used: how steep the steepest edge in each patch of writing is, against that patch's own
// contrast. Its limit is chosen on one half of the 150 real photos (no new good photo refused there) and measured on the other half, 200 times.
// Run: npx vite-node packages/engines/in-good-order/bench/second-signal.ts <folder with the 150 photos and labels.json>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeImage } from '../src/decode';
import { grayFit, laplacianVariance } from '../src/image';
import { DEFAULT_SETTINGS } from '../src/index';

const dir = process.argv[process.argv.length - 1];
const labels: { file: string; finereader: number }[] = JSON.parse(readFileSync(join(dir, 'labels.json'), 'utf8'));

function slopes(img: any): number[] {
  const { g, w, h } = grayFit(img, 1000);
  const T = 24;
  const out: number[] = [];
  for (let ty = 1; ty + T < h - 1; ty += T) {
    for (let tx = 1; tx + T < w - 1; tx += T) {
      const values: number[] = [];
      let steep = 0;
      for (let y = ty; y < ty + T; y++) {
        for (let x = tx; x < tx + T; x++) {
          const i = y * w + x;
          values.push(g[i]);
          const gx = Math.abs(g[i + 1] - g[i - 1]) / 2;
          const gy = Math.abs(g[i + w] - g[i - w]) / 2;
          steep = Math.max(steep, gx, gy);
        }
      }
      values.sort((a, b) => a - b);
      const range = values[Math.floor(values.length * 0.95)] - values[Math.floor(values.length * 0.05)];
      if (range >= 40) out.push(steep / range);
    }
  }
  return out.sort((a, b) => a - b);
}

const rows: { file: string; read: number; lap: number; edge: number }[] = [];
for (const l of labels) {
  const img = await decodeImage(new Uint8Array(readFileSync(join(dir, l.file))));
  const all = slopes(img);
  rows.push({ file: l.file, read: l.finereader, lap: laplacianVariance(img!), edge: all.length ? all[Math.floor(all.length * 0.75)] : 0 });
}

// 200 fixed shuffles. In each, the limit is chosen on one half (the lowest edge among the good photos the first signal passes, so no
// further good photo is refused there) and counted only on the other half.
let seed = 1;
const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const first = (r: { lap: number }) => r.lap < DEFAULT_SETTINGS.blurMinVariance;
const SPLITS = 200;
const sum = { unreadable: 0, readable: 0, half: 0, splitsRefusingAGoodOne: 0 };
for (let k = 0; k < SPLITS; k++) {
  const order = [...rows].sort((a, b) => a.file.localeCompare(b.file));
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const limit = Math.min(...order.slice(0, 75).filter((r) => r.read >= 90 && !first(r)).map((r) => r.edge));
  const extra = order.slice(75).filter((r) => !first(r) && r.edge < limit);
  sum.unreadable += extra.filter((r) => r.read < 50).length;
  sum.half += extra.filter((r) => r.read >= 50 && r.read < 90).length;
  const good = extra.filter((r) => r.read >= 90).length;
  sum.readable += good;
  if (good > 0) sum.splitsRefusingAGoodOne++;
}
const mean = (n: number) => (n / SPLITS).toFixed(1);
console.log(`on the half not used to choose the limit, on average over ${SPLITS} splits, the second signal refused ${mean(sum.unreadable)} more unreadable, ${mean(sum.readable)} more readable and ${mean(sum.half)} more half readable photos`);
console.log(`it refused at least one more readable photo in ${sum.splitsRefusingAGoodOne} of ${SPLITS} splits`);
