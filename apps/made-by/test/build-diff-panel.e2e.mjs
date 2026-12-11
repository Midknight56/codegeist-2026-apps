// A second build shows what changed since the one before: new files, which the record does not know, which are made with AI.
// Run: node apps/made-by/test/build-diff-panel.e2e.mjs
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from './harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app);
let failed = false;
try {
  await h.press('Load Lanternfall');
  assert.equal(await h.f.getByText('What changed since build', { exact: false }).count(), 0, 'one build: nothing to compare with');
  await h.press('Use the file list of build 0.42');
  await h.settle();
  const panel = await h.text('.panel:has(h2:text-matches("What changed since build"))');
  assert.match(panel, /What changed since build 0\.41/i);
  assert.match(panel, /\d+ new files?/);
  assert.match(panel, /not in the record/);
  assert.match(panel, /made or edited with AI/);
  console.log('  ok  ' + panel.replace(/\s+/g, ' ').slice(0, 160));
  assert.deepEqual(h.errors, [], 'no errors on the page');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 5).join(' '));
} finally {
  await h.close();
}
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
