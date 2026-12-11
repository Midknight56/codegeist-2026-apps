// One press ticks every old mark that is not yet seen as "as before"; the changed and new marks still wait for a decision.
// Run: node apps/loan-home/test/tick-all-as-before.e2e.mjs
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app, { viewport: { width: 1152, height: 900 } });
let failed = false;
const object = async () => (await h.invoke('getState')).loan.objects.find((o) => o.number === 'HM-007');
try {
  await h.press('Load loan L-2026-014');
  await h.tab('Return check');
  await h.f.locator('.otag', { hasText: 'HM-007' }).first().click();
  const before = await object();
  const unseen = before.marks.filter((m) => (before.returnCheck.entries[m.id]?.state ?? 'not-yet-seen') === 'not-yet-seen').length;
  assert.ok(unseen > 0, 'the sample has marks not yet seen');
  await h.press(`Confirm the ${unseen} old ${unseen === 1 ? 'mark' : 'marks'} nobody has looked at ${unseen === 1 ? 'is' : 'are'} unchanged`);
  await h.settle();
  const after = await object();
  const still = after.marks.filter((m) => (after.returnCheck.entries[m.id]?.state ?? 'not-yet-seen') === 'not-yet-seen').length;
  assert.equal(still, 0, 'no old mark is left unseen');
  const changed = after.marks.filter((m) => after.returnCheck.entries[m.id]?.state === 'changed').length;
  assert.ok(changed >= 1, 'a mark that was ticked as changed stays changed');
  console.log(`  ok  ${unseen} ticked as before in one press; ${changed} changed mark kept`);
  assert.equal(after.returnCheck.newMarks.every((m) => !m.decision), true, 'the new marks still wait for a decision');
  console.log('  ok  the new marks still wait for a decision');
  assert.deepEqual(h.errors, [], 'no errors on the page');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 5).join(' '));
} finally {
  await h.close();
}
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
