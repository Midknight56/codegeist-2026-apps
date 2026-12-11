// Walk: the rules a label gives about handling, and a file with an empty temperature that a person chooses to leave out.
// Run: node apps/cold-verdict/test/handling.e2e.mjs   (SHOTS=<folder> keeps pictures)
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS;
const ok = (what) => console.log('  ok  ' + what);
let failed = false;
const h = await harness(app, { viewport: { width: 1152, height: 900 } });
try {
  console.log('1. the rules are set on the Product screen and saved with the allowance');
  await h.press('Load lot L-2291');
  await h.tab('Product');
  await h.f.locator('details.more').filter({ hasText: 'More limits' }).evaluate((d) => { d.open = true; });
  await h.f.getByLabel('Days to use it within').fill('14');
  await h.f.getByRole('group', { name: 'Rules about handling' }).getByLabel('One time out only').check();
  await h.press(/^Save and accept/);
  await h.settle();
  const saved = (await h.invoke('getState')).profiles[0];
  assert.deepEqual(saved.handling, { oneTime: true, useWithinHours: 336 });
  ok('saved as one time out only and 14 days: ' + JSON.stringify(saved.handling));
  await h.tab('Product');
  assert.equal(await h.f.getByLabel('Days to use it within').inputValue(), '14');
  ok('and read back on the screen');

  console.log('2. the lot is held for a second time out, in the label\'s words');
  await h.tab('Lots');
  const lot = await h.text();
  assert.match(lot, /Taken out of the range \d+ times\. The profile allows one time/);
  assert.match(lot, /Out of the range \d+ times/);
  ok('the lot says how often it was out');
  if (SHOTS) await h.page.screenshot({ path: join(SHOTS, 'cv-handling-lot.png') });

  console.log('3. switching a rule off leaves nothing behind');
  await h.tab('Product');
  await h.f.getByRole('group', { name: 'Rules about handling' }).getByLabel('One time out only').uncheck();
  await h.f.getByLabel('Days to use it within').fill('');
  await h.press(/^Save and accept/);
  await h.settle();
  assert.equal((await h.invoke('getState')).profiles[0].handling, undefined);
  ok('no handling rules stored');

  console.log('4. a file with an empty temperature is not judged until a person chooses');
  await h.tab('Records');
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.getByPlaceholder('Lot number').fill('F-1');
  await h.f.getByPlaceholder('What is this record').fill('Freezer log');
  const rows = ['stamp,mode,dsTemperature'];
  for (let i = 0; i < 40; i++) rows.push(`2026-08-21 ${String(8 + Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}:00,closed,${i === 12 ? '' : '-31.5'}`);
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.locator('input[type=file]').setInputFiles({ name: 'freezer.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n') + '\n') });
  await h.settle();
  assert.match(await h.text(), /does not say Celsius or Fahrenheit|no readable time or temperature/i);
  await h.press('Use these columns');
  await h.settle();
  assert.match(await h.text(), /1 row has a date but no readable time or temperature/i);
  assert.equal(await h.f.getByLabel(/Leave out the 1 row with no temperature/).count(), 1);
  ok('it says what is wrong and offers the choice');
  if (SHOTS) await h.page.screenshot({ path: join(SHOTS, 'cv-blank-choice.png') });
  await h.f.getByLabel(/Leave out the 1 row with no temperature/).check();
  await h.press('Use these columns');
  await h.settle();
  const t = (await h.invoke('getState')).tickets.find((x) => x.fileName === 'freezer.csv');
  assert.ok(t, 'the record is kept');
  assert.match(await h.text(), /1 row had a time and no temperature\. It was left out, as chosen\./);
  ok('the record is judged and says that a row was left out');

  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 6).join(' '));
  if (SHOTS) await h.page.screenshot({ path: join(SHOTS, 'fail.png') });
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
