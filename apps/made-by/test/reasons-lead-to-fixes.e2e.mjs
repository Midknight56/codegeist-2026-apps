// the real screens and server code, with the site's answers stood in.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from './harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app);
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
const select = (label, value) => h.f.getByLabel(label, { exact: true }).selectOption(value);
let failed = false;
try {
  console.log('1. each reason takes you to the screen that fixes it');
  await h.press('Load Lanternfall');
  await h.press('Open The roll to add them');
  await has('Missing from the credits');
  await h.press('Add all 7');

  console.log('2. a missing origin shows on Outputs, and a rewritten statement can be copied');
  await h.tab('Assets');
  await h.f.getByLabel('Search assets').fill('menu_bg_temp');
  await h.settle();
  assert.equal(await h.f.locator('table.grid tbody tr').count(), 1, 'search finds one asset');
  console.log('  ok  search finds one asset');
  await h.f.locator('table.grid select[aria-label^="Origin:"]').first().selectOption('');
  await h.tab('Outputs');
  await has('Needs:');
  const sentence = (await h.text('.panel:nth-of-type(2) .statement')).replace(/^Tag: (Yes|No)\. /, '');
  assert.match(String(await h.action('saveStatementAction', { kind: 'indie', text: sentence })), /^Saved/, 'the rewritten text is saved');
  console.log('3. a second game beside the first');
  await h.tab('Settings'); await h.unfold();
  await h.f.getByLabel('Name of another game').fill('Tide Clock');
  await h.press('Add a game');
  await h.tab('Assets');
  await has('No assets yet');
  await select('Game', { label: 'Lanternfall' });
  await h.settle();
  await h.tab('Outputs');
  await has('Copy the rewritten text');
  await h.tab('The roll');
  await has('Nobody is missing');

  console.log('4. a person gets a second role, is opted out and back, and can be removed');
  await h.f.getByLabel('Show role, part and Edit').check();
  await h.f.locator('button[aria-label^="Edit "]').first().click();
  await h.settle();
  await h.f.getByLabel('Other roles, separated by commas').fill('Writer');
  await h.press('Save the person');
  await has('/ Writer');
  await h.tab('My credit');
  await h.f.getByPlaceholder("The person's own words", { exact: false }).fill('Please leave me out.');
  await h.press('Record the opt out');
  await has('The written statement: "Please leave me out."');
  await h.press('Undo the opt out');
  await has('listed again');
  await h.tab('The roll');
  await h.f.getByLabel('Show role, part and Edit').check();
  await h.f.locator('button[aria-label^="Edit "]').first().click();
  await h.settle();
  const who = await h.text('.panel.editor h2');
  await h.press('Remove from the record');
  await h.press('Yes, remove');
  await h.settle();
  assert.ok(!(await h.invoke('getState')).record.people.some((p) => p.name.toUpperCase() === who.toUpperCase()), 'the person is gone');
  console.log('  ok  the person is gone');

  console.log('5. the rule of a Lead title can be changed, and the tool calls are there');
  await h.tab('Settings'); await h.unfold();
  await h.unfold();
  await has('percent of the project');
  await has('log-asset-origin {"game":"Lanternfall"');
  await h.press('Remove this game');
  await h.press('Yes, remove Lanternfall');
  await h.settle();
  assert.deepEqual((await h.invoke('getState')).games.map((g) => g.name), ['Tide Clock']);
  console.log('  ok  one game left');

  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
