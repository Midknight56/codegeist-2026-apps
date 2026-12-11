// The harbour painting's photographs, the next open object, the currency of a value and the
// facilities history after an untick.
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
  await h.press('Load loan L-2026-014');

  console.log('1. the harbour painting shows its two photographs');
  await h.tab('Return check');
  await h.f.getByRole('button', { name: /HM-007/ }).first().click();
  await h.press('Next open object: HM-003');
  await has('Harbour view, oil painting');
  await h.f.locator('.pic img.photo').nth(1).waitFor({ timeout: 8000 });
  await shot('hm003');

  console.log('2. a value has its currency');
  await h.tab('Objects');
  if (await h.f.getByRole('button', { name: 'All objects' }).count()) await h.press('All objects');
  await h.f.getByRole('button', { name: /HM-001/ }).first().click();
  await h.f.locator('.pic img.photo').first().waitFor({ timeout: 8000 });
  await h.f.getByLabel('Currency, three letters').fill('gbp');
  await h.press('Save the object');
  await h.settle();
  assert.equal((await h.invoke('getState')).loan.objects[0].currency, 'GBP');
  console.log('  ok  GBP');
  await shot('hm001');

  console.log('3. an untick shows who had checked, at once');
  await h.tab('Loan file');
  await h.f.locator('details.panel.fold', { hasText: 'The loan file' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.locator('details.panel.fold', { hasText: 'Papers of this loan' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.getByText('Facilities and conditions').click();
  const box = h.f.getByRole('checkbox', { name: 'Facilities report received and checked' });
  if (!(await box.isChecked())) { await box.check(); await h.settle(); }
  await box.uncheck();
  await has('Earlier check by');
  console.log('4. a paper goes onto a work item and is listed on the loan and in the packet');
  await h.f.getByLabel('Work item for the paper').fill('reg-12');
  await h.f.getByLabel('Paper file').setInputFiles({ name: 'agreement signed.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
  await has('agreement signed.pdf is on REG-12.');
  const sent = await h.f.locator('body').evaluate(() => window.__attached);
  assert.ok(sent.u.endsWith('/issue/REG-12/attachments'), sent.u);
  await h.settle();
  assert.equal((await h.invoke('getState')).loan.papers[0].workItem, 'REG-12');
  await shot('papers');
  await h.tab('Packets');
  await has('Signed agreement: agreement signed.pdf, on REG-12');

  console.log('5. the same object on a later loan shows what was found before');
  await h.tab('Loans');
  await h.press('Start another loan');
  await h.settle();
  await h.tab('Objects');
  await h.f.getByPlaceholder('Object number').fill('HM-007');
  await h.f.getByPlaceholder('What it is').fill('Red raku tea bowl');
  await h.press('Add');
  await h.settle();
  await h.f.getByRole('button', { name: /HM-007/ }).first().click();
  await has('This object on other loans');
  await has('found when it came back');
  await h.f.getByRole('button', { name: 'Use HM-007-n1 of L-2026-014' }).click();
  await has('Now click the picture where you see it.');
  await h.f.locator('.pic').first().click({ position: { x: 120, y: 90 } });
  assert.equal(await h.f.getByPlaceholder('Note').inputValue(), 'fresh chip, sharp edge');
  console.log('  ok  the note is filled in');
  await shot('elsewhere');
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
