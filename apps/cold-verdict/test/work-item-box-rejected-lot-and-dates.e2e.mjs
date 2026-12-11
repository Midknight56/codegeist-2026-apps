// The box on a work item, a rejected lot, and a date that reads two ways.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const csv = ['Date,Time,Temperature C', '2026-04-01,08:00:00,5', '2026-04-01,08:30:00,9.4', '2026-04-01,09:00:00,5'].join('\n');
const h = await harness(app, { context: { extension: { type: 'jira:issuePanel', issue: { key: 'GOODS-7' } } }, jira: (u) => {
  if (u.includes('/attachment/content/')) return csv;
  if (u.includes('/issue/GOODS-7?')) return { fields: { attachment: [{ id: '1', filename: 'truck.csv', size: 120 }] } };
  return {};
} });
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
let failed = false;
try {
  console.log('1. the box on a work item judges a file attached to it, and decides the hold');
  await h.invoke('loadSample');
  await h.f.locator('body').evaluate(() => location.reload());
  await h.page.waitForTimeout(800);
  await has('No temperature record belongs to this work item yet.');
  await h.f.getByLabel('Lot of the file').fill('L-2291');
  await h.press('List the logger files here');
  await h.press('Judge truck.csv');
  await h.settle(); await h.settle();
  await has('of 72 allowed hours used');
  await h.f.locator('input[aria-label^="Reason for"]').fill('Over the allowance.');
  await h.press('Reject');
  await h.settle(); await h.settle();
  await has('Rejected');
  // SHOTS=<file> keeps a picture of the box
  if (process.env.SHOTS) await h.page.screenshot({ path: process.env.SHOTS, clip: { x: 0, y: 0, width: 1280, height: 420 } });

  console.log('2. the lot stays rejected on its other records');
  const s = await h.invoke('getState');
  assert.equal(s.holds.filter((x) => x.status === 'rejected').length, 1);
  console.log('  ok  one rejection stored');

  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
