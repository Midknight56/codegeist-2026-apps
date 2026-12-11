// The real screens and server code, with the site's answers stood in.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { harness } from '../../made-by/test/harness.mjs';

const pdfBytes = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'docs', 'evidence', 'cold-verdict', 'live-files', 'truck_report.pdf'));

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const seen = [];
const csv = ['Date,Time,Temperature C', '2026-04-01,08:00:00,5', '2026-04-01,08:30:00,5', '2026-04-01,09:00:00,5'].join('\n');
const h = await harness(app, { jira: (u) => {
  seen.push(u);
  if (u.includes('/attachment/content/10002')) return pdfBytes;
  if (u.includes('/attachment/content/')) return csv;
  if (u.includes('/issue/QA-2?')) return { key: 'QA-2', fields: { attachment: [{ id: '10002', filename: 'truck_report.pdf', size: pdfBytes.length }] } };
  if (u.includes('/issue/QA-1?')) return { key: 'QA-1', fields: { attachment: [{ id: '10001', filename: 'truck_7.csv', size: 200 }] } };
  if (u.includes('/project/search')) return { values: [{ key: 'QA', name: 'Quality' }] };
  if (u.includes('/project/QA')) return { issueTypes: [{ id: '1', name: 'Task', subtask: false }] };
  if (u.includes('/user/search')) return [{ accountId: 'u-7', displayName: 'Kai North', accountType: 'atlassian' }];
  if (u.endsWith('/rest/api/3/issue')) return { key: 'QA-5' };
  return {};
} });
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
let failed = false;
try {
  console.log('1. judge a file attached to a work item, then put the ticket right and remove it');
  await h.press('Load lot L-2291');
  await h.unfold();
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.getByLabel('Work item key').fill('QA-1');
  await h.unfold();
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.press('List its files');
  await h.press('Judge truck_7.csv');
  await h.settle(); await h.settle();
  await has('Read from');
  await h.f.locator('details.more').evaluate((d) => { d.open = true; });
  await h.f.getByLabel('Lot of this record').fill('L-NEW');
  await h.press('Save the record');
  await has('Lot L-NEW');
  await h.press('Remove this record');
  await h.press('Yes, remove');
  await h.settle();
  assert.equal((await h.invoke('getState')).tickets.length, 3);
  console.log('  ok  three tickets again');

  console.log('1b. a PDF report attached to a work item is listed and read like one dropped here');
  await h.unfold();
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.getByLabel('Work item key').fill('QA-2');
  await h.unfold();
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.press('List its files');
  await h.press('Judge truck_report.pdf');
  await has('readings were read from the PDF');
  await h.settle(); await h.settle();
  assert.equal((await h.invoke('getState')).tickets.length, 4);
  console.log('  ok  a fourth record from the PDF');
  await h.f.locator('details.more').evaluate((d) => { d.open = true; });
  await h.press('Remove this record');
  await h.press('Yes, remove');
  await h.settle();

  console.log('2. a hold goes to a person, and the decision is written back');
  await h.tab('Holds');
  await h.unfold();
  await h.f.getByLabel('Find a person by name').fill('kai');
  await h.f.getByRole('button', { name: 'Find', exact: true }).click();
  await h.settle();
  await h.press('Give it to Kai North');
  await has('It goes to Kai North');
  await h.unfold();
  await h.f.getByLabel('Project for the work item').selectOption('QA');
  await h.unfold();
  await h.press('Open a work item');
  await has('QA-5');
  await h.f.getByRole('radio', { name: 'Reject' }).first().check();
  await h.f.locator('textarea').first().fill('Over the allowance.');
  await h.press('Record the decision');
  await h.settle();
  assert.ok(seen.some((u) => u.includes('/issue/QA-5/comment')), 'the decision is written on the work item');
  console.log('  ok  written on the work item');
  const decidedRow = await h.text('.panel:has(h2:text("Decided")) tbody tr');
  assert.match(decidedRow, /Hold for quality, rule 6a/);
  assert.match(decidedRow, /lot L-2291/);
  console.log('  ok  the decided list says what the code said, with its rule');
  await h.press('QA-5');
  assert.equal(await h.f.locator('body').evaluate(() => window.__opened), '/browse/QA-5');
  console.log('  ok  the key opens the work item');

  console.log('3. deleting an allowance asks first, and the method lists every product');
  await h.tab('Product');
  await h.press('Delete the allowance');
  await has('Yes, delete the allowance');
  await h.press('Keep it');
  await h.press('Add another product');
  await h.f.getByLabel('Product name').fill('Frozen reagent');
  await h.f.getByLabel('Source', { exact: false }).fill('Letter FR-1');
  await h.press('Add a band');
  await h.f.getByLabel('Hours of band 1').fill('5');
  await h.press('Save and accept');
  await h.settle();
  await h.tab('Method');
  await has('The allowances in use');
  await has('Frozen reagent, version 1');

  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
