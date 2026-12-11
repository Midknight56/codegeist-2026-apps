// The record screen keeps the verdict, the line and the lot's
// bars in front, with the rest behind "More", and the box on a work item draws the lot's bars too.
// Run: npm run e2e:record-screen-and-work-item-box -w @cg/app-cold-verdict
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS;
const ok = (what) => console.log('  ok  ' + what);
let failed = false;
const walk = async (options, steps) => {
  const h = await harness(app, options);
  try {
    await steps(h);
    assert.deepEqual(h.errors, [], 'no errors on the page');
  } catch (e) {
    failed = true;
    console.log('FAIL:', e.message.split('\n').slice(0, 6).join(' '));
    if (SHOTS) await h.page.screenshot({ path: join(SHOTS, 'fail.png') });
  } finally {
    await h.close();
  }
};

console.log('1. the record screen');
await walk({}, async (h) => {
  await h.press('Load lot L-2291');
  await h.tab('Records');
  if (await h.f.getByRole('button', { name: 'All records' }).count()) await h.press('All records');
  await h.f.locator('table.tickets tbody tr', { hasText: 'NWD-103' }).click();
  await h.settle();
  const more = h.f.locator('details.more');
  assert.equal(await more.count(), 1);
  assert.equal(await more.getAttribute('open'), null);
  assert.match(await more.locator('summary').innerText(), /check a note/i);
  assert.equal(await h.f.getByRole('button', { name: 'Check the note' }).isVisible(), false);
  assert.equal(await h.f.locator('.lotbar').first().isVisible(), true);
  ok('the verdict and the lot bars stand in front, the note check is behind More');
  await more.locator('summary').click();
  await h.press('Try: the lot may be released');
  await h.press('Check the note');
  assert.match(await h.text('details.more'), /turns this note down/i);
  assert.match(await h.text('details.more'), /Supporting numbers/i);
  ok('under More: the note check works and the supporting numbers are there');
});

console.log('2. the box on a work item');
const csv = ['Date,Time,Temperature C', '2026-04-01,08:00:00,5', '2026-04-01,08:30:00,9.4', '2026-04-01,09:00:00,5'].join('\n');
await walk({ context: { extension: { type: 'jira:issuePanel', issue: { key: 'GOODS-7' } } }, jira: (u) => {
  if (u.includes('/attachment/content/')) return csv;
  if (u.includes('/issue/GOODS-7?')) return { fields: { attachment: [{ id: '1', filename: 'truck.csv', size: 120 }] } };
  return {};
} }, async (h) => {
  await h.invoke('loadSample');
  await h.f.locator('body').evaluate(() => location.reload());
  await h.page.waitForTimeout(800);
  await h.f.getByLabel('Lot of the file').fill('L-2291');
  await h.press('List the logger files here');
  await h.press('Judge truck.csv');
  await h.settle(); await h.settle();
  assert.ok(await h.f.locator('.issuepanel .lotbar').count() >= 1, 'the box draws the lot');
  assert.match(await h.text('.issuepanel .lotbar'), /of \d+ allowed hours used/);
  ok('the box draws the hours of the lot against the allowance');
  if (SHOTS) await h.page.screenshot({ path: join(SHOTS, 'box.png') });
});

console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
