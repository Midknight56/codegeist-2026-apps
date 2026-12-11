// chips that add up, a dropped build list, statements of the chosen build, an out of date rewrite,
// a drop of pictures that says what it did, and the outside tools panel.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from './harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app);
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
const reload = async () => { await h.f.locator('body').evaluate(() => location.reload()); await h.page.waitForTimeout(800); };
const shot = async (name) => { if (process.env.SHOTS) await h.page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
let failed = false;
try {
  await h.press('Load Lanternfall');
  console.log('1. the origin chips add up to all');
  await h.tab('Assets');
  const chips = await h.f.locator('.chips button').allInnerTexts();
  const n = (t) => Number(t.match(/(\d+)\s*$/)[1]);
  const all = n(chips[0]);
  assert.equal(chips.slice(1, -1).reduce((a, c) => a + n(c), 0), all, chips.join(' | '));
  console.log(`  ok  ${chips.join(' | ')}`);
  await shot('chips');

  console.log('2. a dropped file fills the build list');
  await h.tab('The gate');
  await h.f.locator('.panel', { hasText: "Drop the build's file list" }).evaluate((el) => {
    const data = new DataTransfer();
    data.items.add(new File(['art/one.png\nart/two.png'], 'build.txt', { type: 'text/plain' }));
    el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
  });
  await h.settle();
  assert.match(await h.f.locator('textarea').inputValue(), /art\/two\.png/);
  console.log('  ok  the list is in the box');

  console.log('3. the statements speak about the chosen build, and an old rewrite is said to be old');
  await h.press(/file list of build 0\.42/);
  await h.settle();
  await h.tab('Outputs');
  await has('These statements speak about build 0.42.');
  const now = await h.f.locator('.panel', { hasText: 'Store statement' }).locator('p.statement').first().innerText();
  const said = await h.action('saveStatementAction', { kind: 'store', text: now });
  assert.match(String(said), /^Saved/);
  await reload();
  await h.tab('Outputs');
  await has('Rewritten text, checked by code');
  await h.action('logAssetOriginAction', { asset: 'sound/new_hum.wav', origin: 'made-ai', tool: 'sound tool' });
  await reload();
  await h.tab('Outputs');
  await has('Rewritten text, out of date');
  assert.equal(await h.f.getByRole('button', { name: 'Copy the rewritten text' }).count(), 0);
  await shot('stale');

  console.log('4. a drop of pictures says what it did');
  await h.tab('Assets');
  await h.f.locator('input[type=file]').setInputFiles([{ name: 'dock_sketch.png', mimeType: 'image/png', buffer: Buffer.from('PNG....') }]);
  await h.settle();
  await h.press('Add these to the record');
  await has('Added 1. Set the origin of 0 already there. 0 unchanged.');
  assert.equal(await h.f.getByRole('button', { name: 'Add these to the record' }).count(), 0);

  console.log('5. the outside tools panel names four tools and the server');
  await h.tab('Settings'); await h.unfold();
  await has('https://mcp.atlassian.com/forge/');
  for (const t of ['log-asset-origin', 'asset-origin', 'release-gate', 'who-is-missing']) await has(`Tool: ${t}`);
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
