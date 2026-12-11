// The lot's own line, the filter by what stands, many files at once, arrivals on an empty site,
// the lot record, and the message after removing the sample.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const csv = (day) => ['Date,Time,Temperature C', `2026-04-${day},08:00:00,5`, `2026-04-${day},08:30:00,9.4`, `2026-04-${day},09:00:00,5`].join('\n');
const jira = (u) => {
  if (u.includes('/attachment/content/')) return csv('01');
  if (u.includes('?fields=project')) return { key: 'GOODS-7', fields: { project: { key: 'GOODS', projectTypeKey: 'software' } } };
  if (u.includes('/issue/GOODS-7?')) return { fields: { attachment: [{ id: '1', filename: 'truck.csv', size: 120 }] } };
  if (u.includes('/comment')) return {};
  return {};
};
const h = await harness(app, { jira });
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
const reload = async () => { await h.f.locator('body').evaluate(() => location.reload()); await h.page.waitForTimeout(800); };
const shot = async (name) => { if (process.env.SHOTS) await h.page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
let failed = false;
try {
  console.log('1. arrivals show on a site with no records yet');
  await h.invoke('startEmpty', { company: 'x' });
  await h.invoke('saveWatch', { projects: 'GOODS' });
  await h.action('onAttachment', { attachment: { id: '1', issueId: '500', fileName: 'truck.csv', size: 120 } });
  await reload();
  await has('Arrived, not judged yet');
  await h.press('Dismiss');
  await h.settle();
  assert.equal(await h.f.getByText('Arrived, not judged yet').count(), 0);

  console.log('2. the lot line counts every shipment');
  await h.invoke('loadSample');
  await reload();
  await h.tab('Lot');
  await has('5 excursions. 76 of 72 allowed hours used. Hold for quality.');
  await h.f.getByLabel('Work item for the lot record').fill('QA-9');
  await h.press('Write it there');
  await has('Written on QA-9.');
  await shot('lot');

  console.log('3. a rejected record is found under Reject');
  await h.invoke('decideHold', { ticket: 'NWD-103', decision: 'reject', reason: 'Quarantined' });
  await reload();
  await h.unfold();
  await h.f.getByLabel('Show one verdict').selectOption('reject');
  await has('1 of 3 records');

  console.log('4. two files at once become two records');
  await h.unfold();
  await h.f.getByLabel('Show one verdict').selectOption('');
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.getByPlaceholder('Lot number').fill('M-7');
  await h.f.locator('input[type=file]').setInputFiles([
    { name: 'one.csv', mimeType: 'text/csv', buffer: Buffer.from(csv('02')) },
    { name: 'two.csv', mimeType: 'text/csv', buffer: Buffer.from(csv('03')) },
  ]);
  await h.page.waitForTimeout(2500);
  const s = await h.invoke('getState');
  assert.deepEqual(s.tickets.slice(-2).map((t) => [t.fileName, t.lot]), [['one.csv', 'M-7'], ['two.csv', 'M-7']]);
  console.log('  ok  one.csv and two.csv on lot M-7');

  console.log('5. the message after removing the sample shows when your records stay');
  await h.tab('Settings');
  await h.press('Remove the sample');
  await h.settle(); await h.settle();
  await has('Removed 3 records');
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
