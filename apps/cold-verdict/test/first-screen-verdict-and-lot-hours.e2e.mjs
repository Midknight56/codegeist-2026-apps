// The first screen shows a verdict and asks for nothing, and the Lots screen shows the hours
// building up shipment by shipment.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app);
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
const shot = async (name) => { if (process.env.SHOTS) await h.page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
let failed = false;
try {
  console.log('1. the first screen shows a verdict before it asks for anything');
  await has('3 excursions. 76 of 72 allowed hours used. Hold for quality.');
  assert.equal(await h.f.locator('.preview .lotbar').count(), 1);
  // the card says where its button is, and says it truly
  const [button, card] = [await h.f.getByRole('button', { name: 'Load lot L-2291' }).boundingBox(), await h.f.locator('.preview').boundingBox()];
  assert.ok(card.y > button.y, 'the card stands under the button');
  assert.match(await h.text('.preview figcaption'), /the button above/);
  assert.equal(await h.f.getByRole('textbox').count(), 0, 'no field to fill on the first screen');
  await shot('start');
  await h.press('Load lot L-2291');
  console.log('1b. after one press the held record and what the lot can still survive are on the screen');
  await has('Held: NWD-103');
  await has('What this lot can still survive');
  await has('0 more hours above 8 and up to 15 degrees (over by 4)');
  await has('12 more hours above 15 and up to 25 degrees');

  console.log('2. the hours build up over the shipments');
  await h.tab('Lots');
  await has('count the time between a reading in the range and one outside it as outside');
  await has('Hours over the shipments');
  const rows = await h.f.locator('.shipments .lotbar').allInnerTexts();
  assert.deepEqual(rows.map((r) => r.replace(/\s+/g, ' ').trim()), [
    'after NWD-101 72 h allowed 26 of 72 allowed hours used',
    'after NWD-102 72 h allowed 57 of 72 allowed hours used',
    'after NWD-103 72 h allowed 76 of 72 allowed hours used',
  ]);
  console.log('  ok  26, then 57, then 76 of 72');
  await shot('shipments');

  console.log('3. a new site can start with its own file and name the company later');
  await h.tab('Settings');
  await h.press('Remove the sample');
  await has('Removed 3 records');
  await h.press('Judge a file');
  await h.settle();
  await h.tab('Settings');
  await h.f.getByLabel('Company name').waitFor({ timeout: 8000 });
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
