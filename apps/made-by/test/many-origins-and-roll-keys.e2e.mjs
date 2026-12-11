// many origins at once, roles beside the missing people, a refused text on Outputs, the roll's
// keys, finding a person, and a downloaded credits file.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  console.log('1. missing people with their roles');
  await h.tab('The roll');
  assert.match((await h.f.locator('.panel', { hasText: 'Missing from the credits' }).locator('thead').innerText()).toLowerCase(), /role/);
  console.log('  ok  role column');

  console.log('2. many origins at once');
  await h.tab('Assets');
  await h.f.getByLabel('Search assets').fill('mural_far');
  await h.settle();
  await h.press(/^Select all 2 shown/);
  await h.f.getByLabel('Origin for the selected').selectOption('edited-ai');
  await h.press('Set the origin of 2');
  await h.settle();
  const after = await h.invoke('getState');
  assert.equal(after.record.assets.filter((a) => a.file?.includes('mural_far') && a.origin === 'edited-ai').length, 2);
  console.log('  ok  2 assets set');

  console.log('3. a text the check turned down');
  await h.action('saveStatementAction', { kind: 'store', text: 'No generative AI was used.' });
  await reload();
  await h.tab('Outputs');
  await has('Texts the check turned down');
  await has('Not saved.');
  await has('Pre-generated AI content:');
  await shot('outputs');
  const [got] = await Promise.all([h.page.waitForEvent('download', { timeout: 15000 }), h.press('Download as text')]);
  assert.match(readFileSync(await got.path(), 'utf8'), /Design/);
  console.log('  ok  credits file');

  console.log('4. the roll stops on Escape');
  await h.press('Play the credits');
  await h.press('Pause');
  await has('Go on');
  await h.f.locator('.curtain').press('Escape');
  await h.settle();
  assert.equal(await h.f.locator('.curtain').count(), 0);

  console.log('5. a person is found by typing');
  await h.tab('My credit');
  await h.f.getByLabel('Find a person on the record').fill('pia cross');
  assert.match(await h.text('.panel strong'), /Pia Cross/);
  console.log('  ok  Pia Cross');
  console.log('6. the build address, off until turned on');
  await h.tab('Settings');
  await h.unfold();
  await h.press('Turn on and make a key');
  await has('The key, shown this once:');
  const key = (await h.f.locator('code.secret').innerText()).trim();
  assert.ok(key.length >= 40);
  await h.f.locator('.panel', { hasText: 'Let your build system ask the gate' }).last().scrollIntoViewIfNeeded();
  await shot('build-address');
  await h.press('Turn off');
  await h.press('Yes, turn it off');
  await h.f.getByRole('button', { name: 'Turn on and make a key' }).waitFor({ timeout: 8000 });
  console.log('  ok  off again');
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
