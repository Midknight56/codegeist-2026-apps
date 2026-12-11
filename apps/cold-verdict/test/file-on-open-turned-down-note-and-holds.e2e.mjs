// A file fetched only when its record opens, a note the check turned down, the Holds sections,
// the box on a work item with its rule, an arrived file, a total over all bands, and finding a record.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const csv = ['Date,Time,Temperature C', '2026-04-01,08:00:00,5', '2026-04-01,08:30:00,9.4', '2026-04-01,09:00:00,5'].join('\n');
const jira = (u) => {
  if (u.includes('/attachment/content/')) return csv;
  if (u.includes('?fields=project')) return { key: 'GOODS-7', fields: { project: { key: 'GOODS' } } };
  if (u.includes('/issue/GOODS-7?')) return { fields: { attachment: [{ id: '1', filename: 'truck.csv', size: 120 }] } };
  return {};
};
let failed = false;
let h = await harness(app, { jira });
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
const reload = async () => { await h.f.locator('body').evaluate(() => location.reload()); await h.page.waitForTimeout(800); };
const shot = async (name) => { if (process.env.SHOTS) await h.page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
try {
  console.log('1. the temperature line comes when the record is opened');
  await h.invoke('loadSample');
  await h.invoke('getState');
  await reload();
  h.calls.length = 0;
  assert.ok(!h.calls.includes('getFile'));
  await h.f.locator('table.tickets tbody tr', { hasText: 'NWD-103' }).click();
  await h.f.locator('svg').first().waitFor({ timeout: 8000 });
  assert.ok(h.calls.includes('getFile'));
  console.log('  ok  one file fetched for the chart');

  console.log('2. a note the check turned down shows with its answer');
  await h.action('saveNoteAction', { ticket: 'NWD-103', text: 'The lot is within its limits and may be released.' });
  await reload();
  await h.f.locator('table.tickets tbody tr', { hasText: 'NWD-103' }).click();
  await has('Notes the check turned down');
  await has('Not saved.');
  await shot('refused');

  console.log('3. finding a record');
  await h.press('All records');
  await h.unfold();
  await h.f.getByLabel('Find a record').fill('clinic');
  await has('1 of 3 records');

  console.log('4. deciding and sending are two parts of a hold');
  await h.tab('Holds');
  await has('Decide this hold');
  await has('Send it to a project (not needed to decide)');
  await shot('holds');

  console.log('5. a file that arrived is listed and judged with its lot');
  await h.invoke('saveWatch', { projects: 'GOODS' });
  await h.action('onAttachment', { attachment: { issueId: '500', fileName: 'truck.csv' } });
  await reload();
  await has('Arrived, not judged yet');
  await h.f.getByLabel('Lot of truck.csv from GOODS-7').fill('L-2291');
  await shot('arrived');
  await h.press('Judge truck.csv from GOODS-7');
  await h.settle(); await h.settle();
  await has('of 72 allowed hours used');
  const st = await h.invoke('getState');
  assert.deepEqual(st.arrivals, []);

  console.log('6. a total over all bands holds a lot the bands would release');
  await h.tab('Product');
  await h.f.getByLabel('Hours of band 1').fill('200');
  await h.f.locator('details.more').filter({ hasText: 'More limits' }).evaluate((d) => { d.open = true; });
  await h.f.getByLabel('Most hours outside the range in all').fill('60');
  await h.press(/^Save and accept/);
  await h.settle(); await h.settle();
  await h.tab('Records');
  await has('allowed hours outside the range used');
  await h.tab('Lot');
  await has('all bands together');
  await shot('total');
  assert.deepEqual(h.errors, [], 'no errors on the page');
  await h.close();

  console.log('7. the box on a work item shows the rule, and asks for the lot first');
  h = await harness(app, { jira, context: { extension: { type: 'jira:issuePanel', issue: { key: 'GOODS-7' } }, localId: 'ari:cloud:ecosystem::extension/e972de71-31ee-46ae-abbb-14c5100c9be4/c63c1558-21e2-4e90-8f90-62786c26d8c2/static/cv-panel' } });
  await h.invoke('loadSample');
  await reload();
  await has('Give the lot number first');
  assert.equal(await h.f.getByRole('button', { name: 'Judge truck.csv' }).isDisabled(), true);
  await h.f.getByLabel('Lot of the file').fill('L-2291');
  await h.press('Judge truck.csv');
  await h.settle(); await h.settle();
  await has('Rule 6a.');
  await has('judged as');
  await has('Open Cold Verdict for the temperature line and the lot');
  await shot('panel');
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
} finally {
  await h.close().catch(() => undefined);
}
process.exit(failed ? 1 : 0);
