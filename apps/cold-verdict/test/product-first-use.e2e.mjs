// A new site with no allowance on file shows the three steps of a first use before any field.
// Run: node apps/cold-verdict/test/product-first-use.e2e.mjs
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app);
let failed = false;
try {
  await h.press('Judge a file');
  await h.tab('Product');
  const text = await h.text('.panel.empty');
  assert.match(text, /1\. Start from a shape or a published label/);
  assert.match(text, /2\. Type the hours from the maker's letter/);
  assert.match(text, /3\. Read "What this means", name the source, then accept/);
  console.log('  ok  the three steps of a first use are on the screen');
  await h.tab('Method');
  const words = await h.text('.panel:has(h2:text("Words used"))');
  assert.match(words, /A band is a range of temperature/);
  assert.match(words, /An allowance is the hours the maker's letter lets a lot spend in a band/);
  assert.match(words, /A profile is the product's allowances, discard rules and handling rules, accepted by a named person/);
  console.log('  ok  the Method page defines band, allowance and profile');
  await h.tab('Product');

  console.log('2. with no allowance the first answer is a hold, and one button leads to the setup');
  await h.tab('Records');
  const csv = ['Date,Time,Temperature C', '2026-04-01,08:00:00,5', '2026-04-01,08:30:00,5', '2026-04-01,09:00:00,5'].join('\n');
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.getByPlaceholder('Lot number').fill('X-1');
  await h.f.getByPlaceholder('What is this record').fill('First file');
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.locator('input[type=file]').setInputFiles({ name: 'first.csv', mimeType: 'text/csv', buffer: Buffer.from(csv + '\n') });
  await h.settle();
  await h.f.getByText('Rule 2', { exact: false }).first().waitFor({ timeout: 8000 });
  console.log('2b. or the hours from the letter are typed right there, and one press gives the verdict');
  await h.f.getByLabel('Hours allowed above 8 degrees').fill('72');
  await h.f.getByLabel('The letter or label these hours are from').fill('Maker letter 12');
  await h.press(/^Accept as .* and judge/);
  await h.settle();
  await h.f.getByText('Release.', { exact: false }).first().waitFor({ timeout: 8000 });
  const saved = (await h.invoke('getState')).profiles[0];
  assert.equal(saved.bands[0].hours, 72);
  assert.equal(saved.source, 'Maker letter 12');
  assert.ok(saved.acceptedBy, 'accepted by the signed in person');
  assert.ok(saved.bands.some((b) => b.notAllowed && b.lo === 25), 'above 25 is not allowed until the person says otherwise');
  assert.ok(saved.bands.some((b) => b.notAllowed && b.hi === 2), 'below the range is not allowed');
  console.log('  ok  a first own file ends in a real verdict, from numbers the person typed');
  await h.tab('Product');
  await h.press('Delete the allowance');
  await h.press(/^Yes, delete the allowance/);
  await h.settle();
  await h.tab('Records');
  await h.f.locator('table.tickets tbody tr', { hasText: 'First file' }).click();
  await h.settle();
  await h.press('Set up the allowance');
  await h.f.getByText('No allowance on file', { exact: false }).first().waitFor({ timeout: 8000 });
  console.log('  ok  Set up the allowance opens Product, where the first use steps wait');
  assert.deepEqual(h.errors, [], 'no errors on the page');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 5).join(' '));
} finally {
  await h.close();
}
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
