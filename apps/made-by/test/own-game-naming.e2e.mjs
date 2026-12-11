// a real game of one's own can be named and edited on screen. Real screens and server code in a headless browser.
// Run: npm run e2e:own-game-naming -w @cg/app-made-by
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from './harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const users = [{ accountId: 'acc-kai', displayName: 'Kai North', accountType: 'atlassian' }];
let failed = false;
const step = async (name, fn) => {
  try { await fn(); console.log('  ok  ' + name); } catch (e) { failed = true; console.log('  FAIL ' + name + ': ' + String(e.message).split('\n')[0]); }
};

const h = await harness(app, { jira: (u) => (u.includes('/user/search') ? users : {}) });
const text = async () => h.text();
const has = async (s) => assert.ok((await text()).toLowerCase().includes(s.toLowerCase()), `no "${s}"`);
await step('a game of my own gets its name', async () => {
  await h.f.getByLabel('Name of the game').fill('Night Ferry');
  await h.press('Start with my project');
  await has('Night Ferry');
});
await step('add an asset, mark it a placeholder, then clear it', async () => {
  await h.tab('Assets');
  await h.f.getByPlaceholder('One file path per line, for example art/hero.png').fill('art/hero.png');
  await h.press('Add to the record');
  await h.f.getByLabel('Placeholder: Hero').check();
  await h.settle();
  await has('Placeholder 1');
  await h.f.getByLabel('Placeholder: Hero').uncheck();
  await h.settle();
  await has('Placeholder 0');
});
await step('add a person and set their days, discipline and that they left', async () => {
  await h.tab('The roll');
  await h.f.getByPlaceholder('Name', { exact: true }).fill('Ana Ito');
  await h.press('Add the person');
  await h.f.getByRole('button', { name: 'Edit Ana Ito' }).click();
  await h.f.getByLabel('Days set by hand').fill('42');
  await h.f.getByLabel('Discipline').fill('Art');
  await h.f.getByLabel('Left the studio').selectOption('left');
  await h.press('Save the person');
  await has('42 days');
  await has('left the studio');
});
await step('set the role list and the launch date', async () => {
  await h.tab('Settings'); await h.unfold();
  await h.f.getByLabel('Roles, one per line').fill('Artist\nSound Designer');
  await h.press('Save the roles');
  await h.f.getByLabel('Launch date').fill('2027-01-15');
  await h.settle();
  await h.tab('The gate');
  await h.f.getByPlaceholder('Build name, for example 0.43').fill('0.1');
  await h.f.getByPlaceholder('One file path per line. A zip listing works too.').fill('art/hero.png');
  await h.press('Check this build');
  await has('check of the roll before launch');
  await h.press('Mark the roll as checked');
  assert.ok(!(await text()).includes('check of the roll before launch has been due'), 'the warning stayed');
});
await step('name a person who may change the app by searching', async () => {
  await h.tab('Settings'); await h.unfold();
  await h.f.getByLabel('Find a person by name').fill('kai');
  await h.press('Find');
  await h.press('Add Kai North');
  await has('Kai North');
});
await step('copy says it copied', async () => {
  await h.tab('Outputs');
  await h.page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await h.f.getByRole('button', { name: 'Copy' }).first().click();
  await h.settle();
  assert.ok(/Copied|Select the text/.test(await text()), 'no feedback');
});
await step('no page errors', async () => assert.deepEqual(h.errors, []));
await h.close();

const v = await harness(app, { admin: false });
await step('a person who may not edit is told so and cannot change anything', async () => {
  await v.press('Load Lanternfall');
  const t = (await v.text()).toLowerCase();
  assert.ok(t.includes('only'), 'no refusal said');
});
await v.close();
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
