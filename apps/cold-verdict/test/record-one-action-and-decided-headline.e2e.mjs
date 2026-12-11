// A record screen shows one main action: a waiting hold is decided, a decided record is written on its work item. Copy,
// correct and remove wait behind one line. Once a person decided, the headline says the decision, not "Hold for quality".
// Run: node apps/cold-verdict/test/record-one-action-and-decided-headline.e2e.mjs
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS;
const ok = (what) => console.log('  ok  ' + what);
let failed = false;
const h = await harness(app, {});
const openRecord = async (id) => {
  await h.tab('Records');
  if (await h.f.getByRole('button', { name: 'All records' }).count()) await h.press('All records');
  await h.f.locator('table.tickets tbody tr', { hasText: id }).click();
  await h.settle();
};
const primaries = () => h.f.locator('section button.primary:visible').allInnerTexts();
const shown = (name) => h.f.getByRole('button', { name }).isVisible();
try {
  await h.press('Load lot L-2291');
  await openRecord('NWD-103');
  assert.deepEqual(await primaries(), ['Decide this hold']);
  for (const name of ['Copy the record', 'Remove this record', 'Save the record']) assert.equal(await shown(name), false, `${name} waits behind More`);
  assert.equal(await h.f.locator('details.more').count(), 1);
  ok('a waiting hold: one main action, the rest behind one line');

  await h.press('Decide this hold');
  assert.match(await h.f.locator('section .panel h2').first().innerText(), /NWD-103/);
  await h.f.getByRole('radio', { name: 'Reject' }).first().check();
  await h.f.getByPlaceholder('Write the reason. It is kept with the record, with your name.').first().fill('Over the allowance of the lot. Quarantined.');
  await h.press('Record the decision');
  await h.settle();
  await openRecord('NWD-103');
  const head = await h.f.locator('.verdict .bignum').innerText();
  assert.match(head, /^3 excursions\. 76 of 72 allowed hours used\. Rejected by .+\.$/);
  assert.match(await h.f.locator('.verdict').getAttribute('class'), /\breject\b/);
  assert.match(await h.f.locator('.verdict .rule').innerText(), /^The code held it by rule 6a\./);
  ok(`a decided record says the decision: "${head}"`);

  await h.tab('Records');
  if (await h.f.getByRole('button', { name: 'All records' }).count()) await h.press('All records');
  const row = await h.f.locator('table.tickets tbody tr', { hasText: 'NWD-103' }).innerText();
  assert.doesNotMatch(row, /Hold for quality/);
  ok('the list of records says it too');

  await openRecord('NWD-103');
  await h.f.locator('details.more > summary').click();
  assert.equal(await shown('Copy the record'), true);
  ok('Copy the record is behind More');
  assert.deepEqual(h.errors, [], 'no errors on the page');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 8).join(' '));
  if (SHOTS) await h.page.screenshot({ path: join(SHOTS, 'fail.png') });
} finally {
  await h.close();
}
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
