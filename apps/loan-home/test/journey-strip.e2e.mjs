// A strip of the looks of an object, with the new and changed marks set on the stretch where they appeared.
// Run: node apps/loan-home/test/journey-strip.e2e.mjs
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app, { viewport: { width: 1152, height: 900 } });
let failed = false;
const seg = (s) => h.f.locator(`.strip .seg[data-stretch="${s}"]`);
try {
  await h.press('Load loan L-2026-014');
  await h.tab('Return check');
  await h.f.locator('.otag', { hasText: 'HM-007' }).first().click();

  console.log('1. the four looks stand on the strip, and the chip is on the stretch at the borrower');
  assert.equal(await h.f.locator('.strip .node').count(), 4);
  assert.match(await h.text('.strip'), /Before it left[\s\S]*On arrival[\s\S]*Before leaving the borrower[\s\S]*At return/i);
  assert.match(await seg('borrower').innerText(), /N1/);
  assert.doesNotMatch(await seg('out').innerText(), /N1/);
  assert.doesNotMatch(await seg('back').innerText(), /N1/);
  console.log('  ok  N1 sits on "while the borrower had it"');

  console.log('2. the scratch on the other object sits on the way back');
  await h.press('Next open object: HM-003');
  assert.match(await seg('back').innerText(), /N1/);
  console.log('  ok  N1 sits on "on the way back"');

  console.log('3. with one look fewer the chip is shown on both stretches it could be on, marked as a maybe');
  await h.f.locator('details.looksfold').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.press('Remove this look before leaving the borrower');
  await h.settle();
  assert.match(await seg('borrower').innerText(), /N1/);
  assert.match(await seg('back').innerText(), /N1/);
  assert.ok(await seg('back').locator('.slot.maybe').count(), 'the chip is marked as a maybe');
  console.log('  ok  both stretches, as a maybe');
  assert.deepEqual(h.errors, [], 'no errors on the page');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 5).join(' '));
} finally {
  await h.close();
}
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
