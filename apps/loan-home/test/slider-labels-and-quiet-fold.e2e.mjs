// The slider keeps the order of side by side (departure on the left, return on the right), says in plain words what is left to do,
// and the rarely used line up controls stay folded until asked for.
// Run: node apps/loan-home/test/slider-labels-and-quiet-fold.e2e.mjs
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app, { viewport: { width: 1152, height: 900 } });
let failed = false;
try {
  await h.press('Load loan L-2026-014');
  await h.tab('Return check');
  await h.f.locator('.otag', { hasText: 'HM-007' }).first().click();

  console.log('1. the summary says in plain words what is left');
  const summary = await h.text('.journey summary');
  assert.match(summary, /\d+ new or changed marks?, each with its answer below/);
  assert.doesNotMatch(summary, /to place/);
  console.log('  ok  ' + summary.replace(/\s+/g, ' ').trim());

  console.log('2. the line up controls are folded at first');
  const fold = h.f.locator('details.more', { hasText: 'line up the pictures' });
  assert.equal(await fold.evaluate((d) => d.open), false, 'the fold starts closed');
  console.log('  ok  closed');

  console.log('3. the slider has departure on the left and return on the right');
  await h.press('Slider');
  assert.equal((await h.text('.stack .side.left')).trim(), 'At departure');
  assert.equal((await h.text('.stack .side.right')).trim(), 'At return');
  console.log('  ok  departure left, return right');
  assert.deepEqual(h.errors, [], 'no errors on the page');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 5).join(' '));
} finally {
  await h.close();
}
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
