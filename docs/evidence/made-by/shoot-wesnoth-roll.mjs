// Puts the real history of Battle for Wesnoth through Made By itself (its screens and server code, the site stood in): the record is the one
// run-credits.ts builds, with every name replaced by "Author N", so no person is named. The credit rule is set to 30 days of work, the cut
// REAL-DATA.md reads by hand. The gate then says how many worked, how many the credits list and how many are missing.
// Run from the repo root (after run-credits.ts --record <file>): node docs/evidence/made-by/shoot-wesnoth-roll.mjs <record.json>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { harness } from '../../../apps/made-by/test/harness.mjs';

const dir = join(import.meta.dirname);
const found = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const h = await harness(join(dir, '..', '..', '..', 'apps', 'made-by'), { viewport: { width: 1100, height: 1000 }, scale: 2 });
try {
  const started = await h.invoke('startEmpty', { game: 'Battle for Wesnoth' });
  const record = { ...started.record, people: found.people, work: found.work, span: { from: '2000-01-01', to: '2026-12-31' } };
  record.rules = { ...record.rules, whoIsCredited: { on: true, minDays: 30 }, review: { ...record.rules.review, on: false } };
  const saved = await h.invoke('saveRecord', { gameId: started.gameId, record, base: record.rev });
  if (saved.notice) throw new Error(saved.notice);
  await h.f.locator('body').evaluate(() => location.reload());
  await h.page.waitForTimeout(2500);
  await h.tab('The gate');
  await h.settle();
  await h.page.waitForTimeout(1500);
  console.log('gate:', (await h.f.locator('.numbers').innerText()).replace(/\s+/g, ' '));
  await h.page.screenshot({ path: join(dir, '..', '..', 'submission', 'made-by', 'stills', 'real-data-wesnoth-roll.png'), clip: { x: 0, y: 0, width: 1100, height: 300 } });
  if (h.errors.length) throw new Error(h.errors.join('; '));
} finally {
  await h.close();
}
