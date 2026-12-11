// The first screen and its button, a note checked on the record screen without the chat agent, the
// untidy file of the guide rejected, and the allowance marks standing in one line.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const guide = readFileSync(join(app, 'JUDGES.md'), 'utf8').replace(/\r\n/g, '\n');
const untidy = /```\n(Device report[\s\S]*?)\n```/.exec(guide)[1];
const h = await harness(app);
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
const shot = async (name) => { if (process.env.SHOTS) await h.page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
let failed = false;
try {
  console.log('1. the first screen says the three steps, and its button names the lot');
  await has('Give the lot and its logger file');
  await has('Lot L-2291 is one product and three temperature records.');
  await shot('start');
  await h.press('Load lot L-2291');

  console.log('2. a note is checked on the record screen, and nothing is saved');
  await h.f.locator('table.tickets tbody tr', { hasText: 'NWD-103' }).click();
  await h.f.locator('details.more > summary').click();
  await h.press('Try: the lot may be released');
  await h.press('Check the note');
  await has('The check turns this note down');
  await has('the verdict of the code is hold');
  await h.f.getByLabel('Note to check').fill('76 of 72 allowed hours used. Hold for quality.');
  await h.press('Check the note');
  await has('The check passes this note');
  const state = await h.invoke('getState');
  assert.equal(Object.keys(state.notes ?? {}).length, 0, 'checking saves nothing');
  await shot('note');

  console.log('3. the allowance marks of the two bands stand in one line');
  await h.tab('Lots');
  const at = await h.f.locator('.panel', { hasText: "The lot's allowance over every record" }).locator('.lotbar .mark').evaluateAll((m) => m.map((x) => Math.round(x.getBoundingClientRect().left)));
  assert.equal(at.length, 2);
  assert.ok(Math.abs(at[0] - at[1]) <= 1, `marks at ${at.join(' and ')}`);
  console.log(`  ok  both at ${at[0]}`);

  console.log('4. the untidy file of the guide is rejected by rule 3');
  await h.tab('Records');
  if (await h.f.getByRole('button', { name: 'All records' }).count()) await h.press('All records');
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.getByLabel('Lot', { exact: true }).fill('L-2291');
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.locator('input[type=file]').first().setInputFiles({ name: 'untidy.csv', mimeType: 'text/csv', buffer: Buffer.from(untidy) });
  await has('A reading of -0.8 degrees. The profile says discard. Reject.');
  await has('Rule 3.');
  await shot('reject');
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('ROUND 7 WALK: all pass');
} catch (e) {
  failed = true;
  console.log(e.message);
  await h.page.screenshot({ path: 'round7-fail.png', fullPage: true }).catch(() => undefined);
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
