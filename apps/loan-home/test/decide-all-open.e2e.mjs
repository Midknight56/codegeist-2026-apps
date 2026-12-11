// One choice and one press decide every open mark of an object the same way, with the signed in person's name.
// Run: node apps/loan-home/test/decide-all-open.e2e.mjs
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
  const open = before.returnCheck.newMarks.filter((m) => !m.decision).length + before.marks.filter((m) => before.returnCheck.entries[m.id]?.state === 'changed' && !before.returnCheck.entries[m.id]?.decision).length;
  assert.ok(open >= 2, 'the object has two open marks to decide');
  await h.f.getByLabel('Decide the open marks as').selectOption('happened-on-loan');
  await h.press(`Decide the ${open} open marks`);
  await h.settle();
  const after = await object();
  assert.ok(after.returnCheck.newMarks.every((m) => m.decision === 'happened-on-loan'), 'the new marks are decided');
  const changed = after.marks.filter((m) => after.returnCheck.entries[m.id]?.state === 'changed');
  assert.ok(changed.every((m) => after.returnCheck.entries[m.id].decision === 'happened-on-loan'), 'the changed mark is decided');
  console.log(`  ok  ${open} open marks decided with one choice and one press`);
  assert.deepEqual(h.errors, [], 'no errors on the page');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 5).join(' '));
} finally {
  await h.close();
}
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
