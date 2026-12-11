// The start screen buttons, a downloaded packet, the courier's report with its picture,
// the order of the Loan file and finding a loan on the board.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app);
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
const shot = async (name) => { if (process.env.SHOTS) await h.page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
let failed = false;
try {
  console.log('1. the start screen buttons keep their own height');
  const one = await h.f.getByRole('button', { name: 'Load loan L-2026-014' }).boundingBox();
  assert.ok(one.height < 48, `${one.height} px`);
  console.log(`  ok  ${Math.round(one.height)} px`);
  await shot('start');
  await h.press('Load loan L-2026-014');

  console.log('2. the return packet is downloaded as one page with its pictures');
  await h.tab('Packets');
  const [got] = await Promise.all([h.page.waitForEvent('download', { timeout: 15000 }), h.press('Download the packet')]);
  assert.equal(got.suggestedFilename(), 'return-packet-L-2026-014.html');
  const html = readFileSync(await got.path(), 'utf8');
  assert.match(html, /<img/);
  assert.match(html, /Return packet\. L-2026-014/);
  console.log('  ok  return-packet-L-2026-014.html');
  await has('Saved return-packet-L-2026-014.html to your downloads.');

  console.log('3. the courier sees the object with its marks');
  await h.f.getByRole('combobox').first().selectOption('HM-007');
  await has('HM-007 as it left');
  await h.f.locator('.pic img.photo').first().waitFor({ timeout: 8000 });
  assert.equal(await h.f.locator('.pic .mark, .pic button, .pic [class*=mk]').count() >= 4, true);
  await shot('courier');
  const [rep] = await Promise.all([h.page.waitForEvent('download', { timeout: 15000 }), h.press('Download the report')]);
  assert.match(readFileSync(await rep.path(), 'utf8'), /class="mk old"/);

  console.log('4. the gates come before the fields and the linked papers');
  await h.tab('Loan file');
  await h.f.locator('details.panel.fold', { hasText: 'The loan file' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.locator('details.panel.fold', { hasText: 'Papers of this loan' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  const heads = await h.f.locator('main h2, main h3').allInnerTexts();
  const at = (w) => heads.findIndex((x) => x.toLowerCase().includes(w));
  assert.ok(at('the gates') < at('the loan file') && at('the loan file') < at('linked papers'), heads.join(' | '));
  await has('Approval and agreement');
  await shot('loanfile');

  console.log('5. a loan is found on the board');
  await h.tab('Loans');
  await h.press('Start another loan');
  await h.tab('Loans');
  await h.f.getByLabel('Find a loan').fill('northgate');
  await h.settle();
  assert.ok((await h.f.locator('button.card').count()) >= 1);
  await has('Find a loan');
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
