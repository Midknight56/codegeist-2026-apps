// Read the work from the gate: the press is answered on the same screen, under the list, not only at the foot of The roll.
// Run: node apps/made-by/test/read-work-from-the-gate.e2e.mjs
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from './harness.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ana = { accountId: 'a1', displayName: 'Ana Ruiz', accountType: 'atlassian' };
const jira = (u) => (u.includes('/search/jql')
  ? { issues: [{ fields: { assignee: ana, resolutiondate: '2026-09-02T10:00:00.000+0000', components: [], comment: { comments: [] }, worklog: { worklogs: [] } }, changelog: { histories: [] } }] }
  : {});
const h = await harness(root, { jira });
const ok = (m) => console.log(`   ok: ${m}`);
try {
  console.log('1. a new game: read the work from the gate');
  await h.f.getByLabel('Name of the game').fill('Tide Clock');
  await h.press('Start with my project');
  await h.settle();
  await h.f.getByLabel('Project key to read').fill('ABC');
  await h.press('Read the work');
  await h.settle();
  const said = h.f.locator('.needs ~ p.ok, .needs + p.ok');
  assert.equal(await said.count(), 1);
  assert.match(await said.innerText(), /^Read 1 work item\. 1 person had work, 1 new to the record\./);
  assert.equal(await said.isVisible(), true);
  ok('the answer is on the gate, under the list');
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  console.error('FAIL:', e.message);
  process.exitCode = 1;
} finally {
  await h.close();
}
