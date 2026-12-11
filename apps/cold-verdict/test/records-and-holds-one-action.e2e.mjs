// Records and Holds each lead with one thing to do; the finders and the work item send wait behind one line each.
// Run: node apps/cold-verdict/test/records-and-holds-one-action.e2e.mjs
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app, { viewport: { width: 1152, height: 900 } });
let failed = false;
try {
  await h.press('Load lot L-2291');

  console.log('1. Records: the held record first, the finders folded');
  await h.f.getByText('Held: NWD-103').waitFor({ timeout: 8000 });
  assert.equal(await h.f.getByLabel('Find a record').isVisible(), false, 'the finder is folded');
  assert.equal(await h.f.getByLabel('Work item key').isVisible(), false, 'the work item lookup is folded');
  await h.f.getByText('Find or filter the records', { exact: true }).click();
  await h.f.getByLabel('Find a record').waitFor({ timeout: 8000 });
  console.log('  ok  folded, and one line opens it');

  console.log('1b. judging a file waits behind one button');
  assert.equal(await h.f.getByPlaceholder('Lot number').isVisible(), false, 'the lot field is hidden until asked');
  assert.equal(await h.f.locator('input[type=file]').isVisible(), false, 'the file pick is hidden until asked');
  const pad = await h.f.locator('details.judge > summary').evaluate((e) => { const c = getComputedStyle(e); return [parseFloat(c.paddingLeft), parseFloat(c.paddingRight), parseFloat(c.paddingTop), c.textDecorationLine]; });
  assert.ok(pad[0] >= 8 && pad[1] >= 8 && pad[2] >= 8, `the button's words stand at least 8 pixels inside its border, got ${pad.slice(0, 3)}`);
  assert.equal(pad[3], 'none', 'it reads as a button, not an underlined link');
  await h.f.getByText('Judge a file', { exact: true }).click();
  await h.f.getByPlaceholder('Lot number').waitFor({ timeout: 8000 });
  console.log('  ok  one button opens it');

  console.log('2. Holds: one main button, the send to a project folded');
  await h.tab('Holds');
  await h.f.getByText('Decide this hold').first().waitFor({ timeout: 8000 });
  assert.equal(await h.f.locator('.panel button.primary').count(), 1, 'one main button on a hold');
  assert.equal(await h.f.getByLabel('Project for the work item').first().isVisible(), false, 'the project pick is folded');
  assert.equal(await h.f.getByRole('button', { name: 'Find my team' }).first().isVisible(), false, 'finding a team is folded');
  await h.f.getByText('Send it to a project (not needed to decide)', { exact: true }).first().click();
  await h.f.getByLabel('Project for the work item').first().waitFor({ timeout: 8000 });
  console.log('  ok  folded, and one line opens it');
  assert.deepEqual(h.errors, [], 'no errors on the page');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 5).join(' '));
} finally {
  await h.close();
}
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
