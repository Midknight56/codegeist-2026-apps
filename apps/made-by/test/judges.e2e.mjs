// Walks JUDGES.md with the real screens and server code and checks every "Expect" line.
// Run: npm run e2e:judges -w @cg/app-made-by
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from './harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS;
const issues = [
  { fields: { assignee: { accountId: 'u1', displayName: 'Ana Ito' }, resolutiondate: '2026-03-04T10:00:00.000+0000', comment: { comments: [{ author: { accountId: 'u2', displayName: 'Bo Lind' }, created: '2026-03-02T09:00:00.000+0000' }] }, worklog: { worklogs: [] } } },
];
const h = await harness(app, { jira: (u) => (u.includes('/search/jql') ? { issues } : undefined) });
let failed = false;
const has = async (expected, where = 'body') => {
  const t = await h.text(where);
  assert.ok(t.toLowerCase().includes(expected.toLowerCase()), `expected "${expected}" in: ${t.slice(0, 600)}`);
  console.log('  ok  ' + expected);
};
const shot = async (name) => { if (SHOTS) await h.page.screenshot({ path: join(SHOTS, name) }); };
try {
  console.log('1. load the sample');
  await h.press('Load Lanternfall');
  await has('2 placeholders are still in this build. 7 people are missing from the credits.', '.stamp');
  await has('ui/menu_bg_temp.png');
  await has('env/rock_07_placeholder.png');
  console.log('     numbers:', await h.text('.numbers'));
  await shot('made-by-gate.png');

  console.log('2. the roll');
  await h.tab('The roll');
  await has('64 people worked on it. The credits list 57. 7 are missing. 3 of them left the studio.');
  await h.press('Add all 7');
  await has('Nobody is missing');

  console.log('3. the next build');
  await h.tab('The gate');
  await h.press('Use the file list of build 0.42');
  await has('Nothing stops this build.', '.stamp');

  console.log('4. the outputs');
  await h.tab('Outputs');
  await has('2 AI placeholders were used in development and removed in build 0.42.');
  console.log('     store:', await h.text('.panel:has(h2:text("Store statement")) .statement'));
  await h.press('Play the credits');
  await has('Lanternfall', '.rolltitle');
  await h.press('Close');

  console.log('5. remove the sample');
  await h.tab('Settings'); await h.unfold();
  await h.press('Remove the sample');
  await has('Removed 214 assets and the sample cast of 64 people. Nothing else was touched.');

  console.log('6. your own project');
  await h.press('Start with my project');
  await h.tab('Assets');
  await h.f.getByPlaceholder('One file path per line, for example art/hero.png').fill('art/hero.png\nsfx/jump.wav');
  await h.press('Add to the record');
  await has('2 assets', 'body').catch(() => has('All 2'));
  for (const s of await h.f.locator('table.grid select[aria-label^="Origin:"]').all()) await s.selectOption('handmade');
  await h.tab('The roll');
  await h.f.getByPlaceholder('Project key, for example ABC').fill('abc');
  await h.press('Read the work');
  await has('Read 1 work item. 2 people had work, 2 new to the record.');
  await has('2 are missing.');
  await h.press('Add all 2');
  await h.f.getByLabel('The team has seen the roll since').fill('2026-01-05');
  await h.settle();
  await h.tab('The gate');
  await h.f.getByPlaceholder('Build name, for example 0.43').fill('0.1');
  await h.f.getByPlaceholder('One file path per line. A zip listing works too.').fill('art/hero.png\nsfx/jump.wav');
  await h.press('Check this build');
  await has('Nothing stops this build.', '.stamp');
  await h.tab('Outputs');
  await has('No generative AI was used in this game.');
  await shot('made-by-own.png');

  console.log('weekly personal data step');
  await h.invoke('saveDelegates', { add: { accountId: 'acc-gone', name: 'Gone Person' } });
  assert.ok((await h.invoke('getState')).viewer.delegates.some((d) => d.accountId === 'acc-gone'), 'the named person is stored');
  await h.weekly(['acc-gone']);
  assert.ok(!(await h.invoke('getState')).viewer.delegates.some((d) => d.accountId === 'acc-gone'), 'the closed account is erased');
  console.log('  ok  a closed account is erased by the weekly step');

  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 3).join(' '));
  await shot('made-by-fail.png');
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
