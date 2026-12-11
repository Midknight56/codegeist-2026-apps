// After round 9, walked on the real screens: one "Advanced" line holds everything a first user does not need, and a new
// project's gate names one next action.
// Run: npm run e2e:advanced-fold-and-next-step -w @cg/app-made-by
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from './harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS;
const h = await harness(app, { viewport: { width: 1152, height: 800 } });
const ok = (what) => console.log('  ok  ' + what);
let failed = false;
try {
  console.log('1. a new project: the gate names the one next thing');
  await h.f.getByLabel('Name of the game').fill('Tide Clock');
  await h.press('Start with my project');
  await h.settle();
  const gold = h.f.locator('button.gold');
  assert.equal(await gold.count(), 1);
  assert.equal(await gold.innerText(), 'Paste a file list');
  await gold.click();
  assert.equal(await h.f.locator('textarea').evaluate((b) => b === b.ownerDocument.activeElement), true);
  ok('one button stands out, and it puts the cursor in the box for the file list');
  // every button of the list stands clear of its words and of the line above and below
  const gaps = await h.f.locator('.needs li button').evaluateAll((all) => all.map((b) => {
    const words = b.ownerDocument.createRange();
    words.setStart(b.parentElement, 0); words.setEnd(b.parentElement, [...b.parentElement.childNodes].indexOf(b));
    return b.getBoundingClientRect().left - words.getBoundingClientRect().right;
  }));
  assert.ok(gaps.every((g) => g >= 12), `space before each button: ${gaps}`);
  const boxes = await h.f.locator('.needs li button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect()).map((r) => [r.top, r.bottom]));
  assert.ok(boxes.every((r, i) => i === 0 || r[0] - boxes[i - 1][1] >= 8), `space between buttons: ${boxes}`);
  ok('the buttons have room around them');
  if (SHOTS) await h.page.screenshot({ path: join(SHOTS, 'mb-first.png') });
  await h.f.locator('.needs').getByRole('button', { name: 'Open Assets' }).first().click();
  await h.settle();
  assert.match(await h.f.locator('header nav button.on').innerText(), /Assets/);
  ok('it goes there');

  console.log('2. settings');
  await h.tab('Settings');
  assert.equal(await h.f.locator('details').count(), 2);
  const row = h.f.getByText('Opt out only by the person', { exact: false }).first();
  for (const hidden of [row, h.f.getByRole('button', { name: 'Turn on and make a key' }), h.f.getByRole('button', { name: 'Copy the address and arguments' })]) assert.equal(await hidden.isVisible(), false);
  assert.match(await h.text('details.advanced > summary'), /10 credit rules/);
  assert.match(await h.text('details.connect > summary'), /Connect your pipeline/);
  ok('the rules, the key and the tool setup wait behind one line');
  if (SHOTS) await h.page.screenshot({ path: join(SHOTS, 'mb-settings.png') });
  await h.press('Change the rules');
  await row.waitFor({ timeout: 8000 });
  ok('the credit rule opens them');
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 5).join(' '));
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
