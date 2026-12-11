// A person with their own file gets a verdict first: on a new site the first form takes the maker's hours before the
// file, and with the loaded lot still there the form says how to get to that.
// Run: node apps/cold-verdict/test/first-form-hours.e2e.mjs
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS;
const ok = (what) => console.log('  ok  ' + what);
let failed = false;
const walk = async (steps) => {
  const h = await harness(app, {});
  try {
    await steps(h);
    assert.deepEqual(h.errors, [], 'no errors on the page');
  } catch (e) {
    failed = true;
    console.log('FAIL:', e.message.split('\n').slice(0, 8).join(' '));
    if (SHOTS) await h.page.screenshot({ path: join(SHOTS, 'fail.png') });
  } finally {
    await h.close();
  }
};
const rows = ['Date,Time,Temperature C'];
for (let i = 0; i < 24; i++) rows.push(`2026-04-01,${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}:00,${i >= 8 && i < 15 ? 12 : 5}`);
const file = { name: 'my_logger.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n') + '\n') };

console.log('1. a new site: the maker\'s hours, then the file, then a verdict');
await walk(async (h) => {
  await h.press('Judge a file');
  assert.equal(await h.f.getByLabel('Hours allowed above 8 degrees').isVisible(), true);
  await h.f.getByLabel('Hours allowed above 8 degrees').fill('48');
  await h.f.getByLabel('The letter or label these hours are from').fill('Maker letter 12');
  await h.press(/^Accept as Dana Lee$/);
  await h.settle();
  assert.equal(await h.f.getByLabel('Hours allowed above 8 degrees').count(), 0);
  await h.f.getByPlaceholder('Lot number').fill('L-77');
  await h.f.locator('input[type=file]').setInputFiles(file);
  await h.settle();
  const said = await h.f.locator('.verdict .bignum').innerText();
  assert.match(said, /4 of 48 allowed hours used\..*Release\./);
  ok(`the first answer is a verdict: "${said}"`);
});

console.log('2. the loaded lot is still there: the form says what to do');
await walk(async (h) => {
  await h.press('Load lot L-2291');
  await h.tab('Records');
  await h.f.locator('details.judge').evaluate((d) => { d.open = true; });
  const line = await h.f.locator('details.judge .loaded').innerText();
  assert.match(line, /Cold chain vial 10 mL/);
  assert.match(line, /Settings/);
  ok(line);
  assert.equal(await h.f.getByLabel('Hours allowed above 8 degrees').count(), 0);
  await h.tab('Settings');
  const button = line.match(/"([^"]+)"/)[1];
  assert.equal(await h.f.getByRole('button', { name: button }).count(), 1);
  ok(`Settings has the button it names: ${button}`);
});

console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
