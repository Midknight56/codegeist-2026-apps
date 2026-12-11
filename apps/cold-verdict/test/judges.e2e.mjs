// Walks JUDGES.md with the real screens and server code and checks every "Expect" line.
// Run: npm run e2e:judges -w @cg/app-cold-verdict
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS;
const h = await harness(app);
let failed = false;
const has = async (expected, where = 'body') => {
  const t = await h.text(where);
  assert.ok(t.toLowerCase().includes(expected.toLowerCase()), `expected "${expected}" in: ${t.slice(0, 900)}`);
  console.log('  ok  ' + expected);
};
const shot = async (name) => { if (SHOTS) await h.page.screenshot({ path: join(SHOTS, name) }); };

// a record of your own: a reading every 30 minutes for 12 hours at 5.0 degrees, with 4 readings at 10.0
const rows = ['Date,Time,Temperature (C)'];
for (let i = 0; i < 24; i++) {
  const iso = new Date(Date.UTC(2026, 4, 4, 8, 0) + i * 30 * 60_000).toISOString();
  rows.push(`${iso.slice(0, 10)},${iso.slice(11, 19)},${i >= 6 && i < 10 ? '10.0' : '5.0'}`);
}
try {
  console.log('1. load the sample');
  await h.press('Load lot L-2291');
  await has('3 excursions. 76 of 72 allowed hours used. Hold for quality.');
  console.log('     list:', (await h.text('table.tickets tbody tr')).slice(0, 700));
  await shot('cold-list.png');

  console.log('2. open the third ticket');
  await h.f.locator('table.tickets tbody tr', { hasText: 'NWD-103' }).click();
  await h.settle();
  console.log('     verdict:', await h.text('.verdict'));
  // the supporting numbers wait under "More"
  await h.f.locator('details.more > summary').click();
  console.log('     facts:', await h.text('ul.facts'));
  await has('19 hours above 8 and up to 15 degrees', 'ul.facts');
  await shot('cold-ticket.png');

  console.log('3. the lot, the product, the method');
  await h.tab('Lot');
  console.log('     lot:', (await h.text('main')).slice(0, 400));
  await h.tab('Product');
  await has('Accepted by Quality lead.');
  await h.tab('Method');
  console.log('     method:', (await h.text('main')).slice(0, 300));

  console.log('4. decide the hold');
  await h.tab('Holds');
  await h.press('Record the decision');
  await has('Choose release or reject.');
  await h.f.getByRole('radio', { name: 'Reject' }).first().check();
  await h.press('Record the decision');
  await has('Write the reason for the decision.');
  await h.f.locator('textarea').first().fill('Over the allowance of the lot');
  await h.press('Record the decision');
  await has('Reject by Dana Lee');

  console.log('5. remove the sample');
  await h.tab('Settings');
  await h.press('Remove the sample');
  console.log('     said:', await h.text('p.ok'));
  await has('Removed 3 records and 1 product. Nothing else was touched.');

  console.log('6. a file of your own');
  await h.press('Judge a file');
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.getByPlaceholder('Lot number').fill('A-1');
  await h.f.getByPlaceholder('What is this record').fill('My first record');
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.locator('input[type=file]').setInputFiles({ name: 'mine.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n') + '\n') });
  await h.settle();
  console.log('     no allowance:', await h.text('.verdict'));
  await has('No allowance on file for this product', '.verdict');
  await h.tab('Product');
  await h.press('Or start with an empty allowance');
  await h.f.getByLabel('Product name').fill('My vaccine');
  await h.press('Add a band');
  const cells = h.f.locator('table.grid tbody tr').first().locator('input');
  await cells.nth(0).fill('above 8 and up to 15 degrees');
  await cells.nth(2).fill('15');
  await cells.nth(3).fill('48');
  await h.f.locator('label.wide textarea').fill('Maker letter M-1');
  await h.press('Save and accept as Dana Lee');
  await has('Accepted by Dana Lee.');
  await h.tab('Records');
  if (await h.f.getByRole('button', { name: 'All records' }).count()) await h.press('All records');
  console.log('     own list:', await h.text('table.tickets tbody tr'));
  await has('2.5 of 48 allowed hours used. 45.5 hours left. Release.');
  await shot('cold-own.png');

  console.log('weekly personal data step');
  await h.invoke('saveDelegates', { add: { accountId: 'acc-gone', name: 'Gone Person' } });
  assert.ok((await h.invoke('getState')).viewer.delegates.some((d) => d.accountId === 'acc-gone'), 'the named person is stored');
  await h.weekly(['acc-gone']);
  assert.ok(!(await h.invoke('getState')).viewer.delegates.some((d) => d.accountId === 'acc-gone'), 'the closed account is erased');
  console.log('  ok  a closed account is erased by the weekly step');

  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
  await shot('cold-fail.png');
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
