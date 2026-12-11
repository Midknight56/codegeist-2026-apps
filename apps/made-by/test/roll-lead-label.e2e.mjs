// The people the roll says are missing are a lead for a person to check, and the screen says so.
// Run: node apps/made-by/test/roll-lead-label.e2e.mjs
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from './harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app);
let failed = false;
try {
  await h.press('Load Lanternfall');
  await h.tab('The roll');
  const panel = await h.text('.panel:has(h2:text("Missing from the credits"))');
  assert.match(panel, /A lead for a person to check, not a finding/);
  console.log('  ok  the missing list says it is a lead, not a finding');
  assert.match(panel, /Add all 7/);
  console.log('  ok  one action adds them all');
  assert.deepEqual(h.errors, [], 'no errors on the page');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 5).join(' '));
} finally {
  await h.close();
}
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
