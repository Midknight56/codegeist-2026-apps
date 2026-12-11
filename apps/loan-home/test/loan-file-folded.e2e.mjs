// The Loan file page leads with the next gate and one main action; the long file and the papers wait behind their headings,
// and a loan that is still being set up shows its file open.
// Run: node apps/loan-home/test/loan-file-folded.e2e.mjs
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app, { viewport: { width: 1152, height: 900 } });
let failed = false;
const fold = (title) => h.f.locator('details.panel.fold', { has: h.f.locator(`summary:has-text("${title}")`) });
try {
  await h.press('Load loan L-2026-014');
  await h.tab('Loan file');

  console.log('1. a returned loan: the next gate and one main button first, the file and the papers folded');
  assert.ok(await h.f.locator('.nextstep').isVisible(), 'the next gate shows');
  assert.equal(await h.f.locator('.head button.primary').count(), 1, 'one main button at the head');
  assert.equal(await fold('The loan file').evaluate((d) => d.open), false, 'the loan file is folded');
  assert.equal(await fold('Papers of this loan').evaluate((d) => d.open), false, 'the papers are folded when there are none');
  assert.equal(await h.f.getByLabel('Borrower', { exact: true }).isVisible(), false, 'no field of the file shows');
  console.log('  ok  folded');

  console.log('2. opening the file shows its fields');
  await h.f.getByText('The loan file', { exact: true }).click();
  await h.f.getByLabel('Borrower', { exact: true }).waitFor({ timeout: 8000 });
  console.log('  ok  the fields show');

  console.log('2b. the Return check keeps adding a photograph and lining up behind one "More" line');
  await h.tab('Return check');
  await h.f.locator('.otag', { hasText: 'HM-007' }).first().click();
  const more = h.f.locator('details.more', { hasText: 'add a photograph' });
  assert.equal(await more.evaluate((d) => d.open), false, 'the More fold starts closed');
  assert.equal(await h.f.getByRole('button', { name: 'Line up the pictures' }).isVisible(), false);
  console.log('  ok  folded');
  await h.tab('Loan file');

  console.log('3. a loan still being set up shows its file open');
  await h.tab('Settings');
  await h.press('Remove the sample');
  await h.f.locator('details.own').evaluate((d) => { d.open = true; });
  await h.press('Start a loan');
  await h.tab('Loan file');
  assert.equal(await fold('The loan file').evaluate((d) => d.open), true, 'the file of a new loan is open');
  console.log('  ok  open for a new loan');
  assert.deepEqual(h.errors, [], 'no errors on the page');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 5).join(' '));
} finally {
  await h.close();
}
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
