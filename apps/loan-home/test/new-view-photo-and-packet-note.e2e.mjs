// The real screens and server code, with the site's answers stood in.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app, { jira: () => ({}) });
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
const openObject = async (number) => {
  if (await h.f.getByRole('button', { name: 'All objects' }).count()) await h.press('All objects');
  await h.f.locator('.otag', { hasText: number }).first().click();
  await h.settle();
};
let failed = false;
try {
  await h.press('Load loan L-2026-014');

  console.log('1. a new view asks for its photo and takes no marks');
  await h.tab('Objects');
  await openObject('HM-007');
  await h.f.getByLabel('Name of another view').fill('Back');
  await h.press('Add a view');
  await h.press('Back');
  await has('Add a picture to place marks');

  console.log('2. a new mark at return can be put right before it is decided');
  await h.tab('Return check');
  await openObject('HM-007');
  await h.f.getByRole('button', { name: 'Edit mark N1' }).click();
  await h.f.getByLabel('Note of the new mark').fill('Fresh chip on the rim.');
  await h.press('Save the change');
  await has('Fresh chip on the rim.');

  console.log('3. the packet holds the note, and the results copy as lines');
  await h.tab('Packets');
  await has('Fresh chip on the rim.');
  await h.f.getByRole('button', { name: 'Copy the results as CSV' }).waitFor();

  console.log('4. with two loans, a card shows that loan on the board');
  await h.tab('Loans');
  await h.press('Start another loan');
  await h.tab('Loan file');
  await h.f.getByLabel('Insurance renewal date').fill('2027-02-01');
  await h.settle();
  await h.tab('Loans');
  await h.tab('Loan file');
  assert.equal(await h.f.getByLabel('Insurance renewal date').inputValue(), '2027-02-01', 'the date is kept with no reference yet');
  console.log('  ok  the renewal date is kept with no reference');
  await h.tab('Loans');
  await h.f.locator('button.card', { hasText: 'L-2026-014' }).click();
  await h.settle();
  await has('Loan L-2026-014.');
  assert.equal(await h.f.locator('button.card.active .tag').innerText(), 'L-2026-014', 'the card on show is marked');
  if (process.env.SHOTS) await h.page.screenshot({ path: process.env.SHOTS });
  assert.deepEqual(h.errors, []);
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL: ' + e.message.split('\n')[0]);
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
