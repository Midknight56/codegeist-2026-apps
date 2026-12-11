// Takes the picture of Made By's gate on the real file list of Space Station 14 (REAL-DATA.md), in the app itself:
// the record holds the files the game's own licence records name, with NO origin (those records say who made a file, not how),
// the credit review is off because no person is read in this run,
// the build list is the 26,523 shipped files, and the gate says what it found. Paths only.
// Run from the repo root: node docs/evidence/made-by/shoot-real-gate.mjs   (writes docs/submission/made-by/stills/real-data-space-station-14.png)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { harness } from '../../../apps/made-by/test/harness.mjs';

const dir = join(import.meta.dirname);
const all = readFileSync(join(dir, 'ss14-assets.txt'), 'utf8').split(/\r?\n/).filter(Boolean);
const missing = new Set(readFileSync(join(dir, 'ss14-no-record.txt'), 'utf8').split(/\r?\n/).filter(Boolean));
const h = await harness(join(dir, '..', '..', '..', 'apps', 'made-by'), { viewport: { width: 1100, height: 1500 }, scale: 2 });
try {
  const started = await h.invoke('startEmpty', { game: 'Space Station 14' });
  const record = started.record;
  record.assets = all.filter((f) => !missing.has(f)).map((f, i) => ({ id: `a${i}`, name: f, file: f, kind: /\.(ogg|wav|mp3|flac|opus)$/i.test(f) ? 'sound' : 'art', ships: 'ships' }));
  record.rules = { ...record.rules, review: { ...record.rules.review, on: false } };
  const saved = await h.invoke('saveRecord', { gameId: started.gameId, record, base: record.rev });
  if (saved.notice) throw new Error(saved.notice);
  await h.f.locator('body').evaluate(() => location.reload());
  await h.page.waitForTimeout(1500);
  // the build list goes in through the same call a build system makes (the app's own build step), as a window cannot take a 1.9 MB paste
  const answer = await h.action('submitBuildAction', { build: '7cef1962', files: all.join('\n') });
  console.log(String(answer).slice(0, 120));
  await h.f.locator('body').evaluate(() => location.reload());
  await h.page.waitForTimeout(1500);
  await h.tab('The gate');
  await h.settle();
  await h.page.waitForTimeout(1500);
  const box = await h.f.locator('.stamp').first().boundingBox();
  await h.page.screenshot({ path: join(dir, '..', '..', 'submission', 'made-by', 'stills', 'real-data-space-station-14.png'), clip: { x: 0, y: Math.max(0, box.y - 275), width: 1100, height: 760 } });
  console.log('taken');
} finally {
  await h.close();
}
