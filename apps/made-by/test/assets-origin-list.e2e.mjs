// A list of files with an origin beside each goes into the record in one press, and a line the app cannot read is named.
// Run: node apps/made-by/test/assets-origin-list.e2e.mjs
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from './harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app);
let failed = false;
try {
  await h.press('Load Lanternfall');
  await h.tab('Assets');
  const before = (await h.invoke('getState')).record.assets.length;
  await h.f.getByPlaceholder(/One file path per line/).fill('art/list_a.png,handmade\nart/list_b.png\tmade-ai\nart/list_c.png: bought\nart/list_d.png,hand drawn\nart/list_e.png');
  await h.press('Add to the record');
  await h.settle();
  const state = await h.invoke('getState');
  const added = state.record.assets.filter((a) => /^art\/list_[a-e]\.png$/.test(a.file ?? ''));
  assert.equal(state.record.assets.length, before + 5);
  const origin = (f) => added.find((a) => a.file === f)?.origin;
  assert.equal(origin('art/list_a.png'), 'handmade');
  assert.equal(origin('art/list_b.png'), 'made-ai');
  assert.equal(origin('art/list_c.png'), 'bought');
  assert.notEqual(origin('art/list_d.png'), 'handmade', 'a line the app cannot read keeps no origin of its own');
  console.log('  ok  five files added, three with the origin beside them');
  await h.f.getByText('Line 4: "hand drawn" is not an origin', { exact: false }).waitFor({ timeout: 8000 });
  console.log('  ok  the unreadable line is named');
  assert.deepEqual(h.errors, [], 'no errors on the page');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 5).join(' '));
} finally {
  await h.close();
}
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
