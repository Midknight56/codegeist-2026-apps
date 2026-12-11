// A decision is saved when a person has chosen it, not at each arrow key press on the way to it.
// Run: node apps/loan-home/test/keyboard-decisions.e2e.mjs
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app, { viewport: { width: 1152, height: 900 } });
let failed = false;
const saved = async () => (await h.invoke('getState')).loan.objects.find((o) => o.number === 'HM-007').returnCheck.newMarks[0].decision;
try {
  await h.press('Load loan L-2026-014');
  await h.tab('Return check');
  await h.f.locator('.otag', { hasText: 'HM-007' }).first().click();
  const pick = h.f.locator('select', { has: h.f.locator('option', { hasText: 'Decide' }) }).first();
  await pick.waitFor({ timeout: 8000 });
  assert.equal(await saved(), undefined, 'the new mark starts undecided');

  console.log('1. arrow keys move through the list and save nothing');
  await pick.focus();
  await pick.press('ArrowDown');
  await pick.press('ArrowDown');
  await h.settle();
  assert.equal(await saved(), undefined, 'nothing was saved on the way');
  console.log('  ok  still undecided after two arrow presses');

  console.log('2. Enter saves the choice that is showing');
  await pick.press('Enter');
  await h.settle();
  const chosen = await saved();
  assert.ok(chosen, 'a decision is saved after Enter');
  console.log('  ok  saved after Enter: ' + chosen);

  console.log('3. a pick with the mouse saves at once');
  const values = await pick.locator('option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
  const other = values.find((v) => v !== chosen);
  await pick.selectOption(other);
  await h.settle();
  assert.equal(await saved(), other, 'the picked decision is saved at once');
  console.log('  ok  a pick saves at once: ' + other);
  assert.deepEqual(h.errors, [], 'no errors on the page');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 5).join(' '));
} finally {
  await h.close();
}
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
