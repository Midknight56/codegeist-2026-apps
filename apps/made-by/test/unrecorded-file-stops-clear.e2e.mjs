// an unrecorded file stops "clear", a fix button lands on its filter, a build named from a
// release, and the outside tools box shown whole.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from './harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app, { jira: (u) => (u.includes('/versions') ? [{ name: '0.43', released: false }, { name: '0.40', released: true }] : {}) });
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
const shot = async (name) => { if (process.env.SHOTS) await h.page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
let failed = false;
try {
  await h.press('Load Lanternfall');
  await has('214 assets. 12 made or edited with AI.');

  console.log('1. the fix button opens the assets it speaks about');
  await h.press('Open Assets to replace or untick them');
  await has('Showing the 2 assets the gate named.');
  assert.equal(await h.f.locator('table.grid tbody tr').count(), 2);
  console.log('  ok  the two named rows');

  console.log('2. a build named from a release, with a file nobody recorded');
  await h.tab('The roll');
  await h.press('Add all 7');
  await h.tab('The gate');
  await h.press(/file list of build 0\.42/);
  await has('Nothing stops this build.');
  const files = (await h.invoke('getState')).record.builds.find((b) => b.name === '0.42').files;
  await h.f.getByLabel('Project of the releases').fill('ABC');
  await h.press('Read the releases');
  await h.press('0.43, not out yet');
  assert.equal(await h.f.getByPlaceholder('Build name, for example 0.43').inputValue(), '0.43');
  await h.f.locator('textarea').fill([...files, 'ui/temp_button.png'].join('\n'));
  await h.press('Check this build');
  await h.settle();
  await has('1 file in this build is not in the record.');
  await has('ui/temp_button.png');
  assert.doesNotMatch(await h.text('.stamp'), /Clear/i);
  await shot('untracked');
  await h.press('Add it to the record, to set the origin');
  await h.settle();
  await has('1 asset in this build has no origin.');

  console.log('3. the outside tools box shows every tool');
  await h.tab('Settings'); await h.unfold();
  const box = await h.f.locator('pre.code').evaluate((el) => ({ hidden: el.scrollHeight - el.clientHeight, text: el.textContent }));
  assert.ok(box.hidden <= 1, `${box.hidden} px hidden`);
  assert.match(box.text, /who-is-missing/);
  console.log('  ok  nothing cut off');
  await h.f.locator('pre.code').scrollIntoViewIfNeeded();
  await shot('tools');
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
