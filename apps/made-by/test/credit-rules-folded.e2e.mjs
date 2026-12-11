// the ten credit rules are folded away until someone wants them.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from './harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const who = { accountId: 'b2', displayName: 'Ben Okafor', accountType: 'atlassian' };
const jira = (u) => (u.includes('/project/10002') ? { issueTypes: [{ id: '3', name: 'Task', subtask: false }] } : u.endsWith('/rest/api/3/issue') ? { key: 'GAME-7' } : u.includes('/search/jql') ? { issues: [{ fields: { assignee: who, resolutiondate: '2026-09-04T10:00:00.000+0000' }, changelog: { histories: [] } }] } : {});
const h = await harness(app, { jira });
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
let failed = false;
try {
  await h.press('Load Lanternfall');
  console.log('1. the credit rule says what it does, and its ten rows wait behind one line');
  await h.tab('Settings');
  await has('30 days or more puts a person in the main list');
  const row = h.f.getByText('Opt out only by the person', { exact: false }).first();
  assert.equal(await row.isVisible(), false, 'the rows are folded');
  await h.press('Change the rules');
  await row.waitFor({ timeout: 8000 });
  console.log('  ok  the rows open');
  console.log('1b. an admin has a release that was not cleared open one work item');
  await h.unfold();
  await h.f.getByRole('checkbox', { name: /Open one work item when a release goes out/ }).check();
  await h.press('Turn on and make a key');
  await h.f.getByRole('checkbox', { name: /Fail the build step on CHECK/ }).check();
  await h.settle();
  assert.equal((await h.invoke('getState')).intakeStrict, true, 'the choice to fail on CHECK is saved');
  await h.settle();
  await h.action('versionReleased', { version: { id: '10', name: '0.41', projectId: 10002 } });
  await h.f.locator('body').evaluate(() => location.reload());
  await h.page.waitForTimeout(900);
  await h.tab('The gate');
  await has('went out on');
  await has('GAME-7');
  console.log('1c. a notice whose work item was deleted can be dismissed');
  await h.press('Dismiss the notice of 0.41');
  await h.settle();
  assert.equal(await h.f.getByText('went out on', { exact: false }).count(), 0, 'the notice is gone');
  console.log('  ok  the notice is gone');
  await h.tab('Settings');
  await h.unfold();
  console.log('2. one day of work reads as one day');
  await h.tab('Settings');
  await h.unfold();
  await h.f.getByLabel('Name of another game').fill('Tide Clock');
  await h.press('Add a game');
  await h.tab('The roll');
  await h.f.getByPlaceholder('Project key, for example ABC').fill('GAME');
  await h.press('Read the work');
  await h.settle();
  await has('1 day');
  assert.ok(!(await h.text()).includes('1 days'), 'no "1 days"');
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('ROUND 8 WALK: all pass');
} catch (e) {
  failed = true;
  console.log(e.message);
  await h.page.screenshot({ path: 'round8-fail.png', fullPage: true }).catch(() => undefined);
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
