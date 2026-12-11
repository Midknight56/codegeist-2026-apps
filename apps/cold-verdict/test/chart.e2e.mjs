// The temperature line: its limits are drawn, a hole in the readings shows, and an excursion tells its facts on hover.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const rows = ['Date,Time,Temperature C'];
for (let i = 0; i < 60; i++) {
  if (i > 20 && i < 40) continue; // the logger said nothing here
  rows.push(`2026-04-01,${String(8 + Math.floor(i / 6)).padStart(2, '0')}:${String((i % 6) * 10).padStart(2, '0')}:00,${i > 45 && i < 52 ? 11.5 : 5}`);
}
const h = await harness(app, { jira: () => ({}) });
let failed = false;
try {
  await h.press('Load lot L-2291');
  await h.settle();
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.locator('input[type=file]').setInputFiles({ name: 'holes.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n')) });
  await h.settle(); await h.settle();
  const chart = h.f.locator('svg.chart').first();
  await chart.waitFor({ timeout: 8000 });
  const words = (await chart.locator('title').allTextContents()).join(' | ');
  assert.match(words, /No readings from 2026-04-01/, 'the hole in the readings is marked');
  assert.match(words, /Out of range from .* peak 11\.5/, 'the excursion says its peak');
  const text = (await chart.locator('text').allTextContents()).join(' | ');
  assert.match(text, /upper limit 8/, 'the upper limit is named');
  assert.match(text, /lower limit 2/, 'the lower limit is named');
  if (process.env.SHOTS) await chart.screenshot({ path: process.env.SHOTS });
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
