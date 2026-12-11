// The conservator line, a new mark's kind, a closed loan that stays closed, and the page field.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app);
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
const reload = async () => { await h.f.locator('body').evaluate(() => location.reload()); await h.page.waitForTimeout(800); };
const shot = async (name) => { if (process.env.SHOTS) await h.page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
let failed = false;
try {
  await h.press('Load loan L-2026-014');
  console.log('1. the board gives the card room');
  const card = await h.f.locator('button.card').first().boundingBox();
  assert.ok(card.width >= 200, `the card is ${card.width} px wide`);
  console.log(`  ok  the card is ${Math.round(card.width)} px wide`);
  await shot('board');

  console.log('2. a new mark can change its kind');
  await h.tab('Return check');
  await h.f.locator('.otag', { hasText: 'HM-007' }).click();
  await h.settle();
  await h.press('Edit mark N1');
  await h.f.getByLabel('Kind of the new mark').selectOption('crack');
  await h.press('Save the change');
  await h.settle();
  await has('crack, 6 mm. fresh chip');

  console.log('3. a conservator who has not answered is said, not hidden');
  const s = await h.invoke('getState', { ref: 'L-2026-014' });
  const loan = s.loan;
  for (const o of loan.objects) {
    for (const m of o.marks) o.returnCheck.entries[m.id] = { state: 'as-before', by: 'Dana Lee', on: '2026-11-19' };
    o.returnCheck.newMarks = o.returnCheck.newMarks.map((m) => ({ ...m, decision: o.number === 'HM-007' ? 'ask-conservator' : 'happened-on-loan', decidedBy: 'Dana Lee', decidedOn: '2026-11-19' }));
  }
  await h.invoke('saveLoan', { loan, base: loan.rev });
  await reload();
  await has('1 waits for a conservator.');
  assert.doesNotMatch(await h.text(), /Every mark is accounted for/);
  await shot('conservator');

  console.log('4. a closed loan is locked until an admin opens it again');
  const again = (await h.invoke('getState', { ref: 'L-2026-014' })).loan;
  await h.invoke('saveLoan', { loan: { ...again, status: 'closed', packetWritten: true, overrides: [{ to: 'closed', by: 'x', reason: 'Agreed with the borrower', on: '2026-12-08' }] }, base: again.rev });
  await reload();
  await h.tab('Return check');
  await has('This loan is closed and its record is locked.');
  await h.f.locator('.otag', { hasText: 'HM-007' }).click();
  await h.settle();
  assert.equal(await h.f.getByRole('button', { name: 'Edit mark N1' }).count(), 0);
  assert.equal(await h.f.locator('table.grid select').first().isDisabled(), true);
  await h.tab('Loan file');
  await has('Closed and locked');
  assert.equal(await h.f.getByLabel('Borrower', { exact: true }).isDisabled(), true);
  await shot('locked');
  await h.f.getByLabel('Why it is opened again').fill('A mark was entered on the wrong object');
  await h.press('Open the loan again');
  await h.settle(); await h.settle();
  assert.equal(await h.f.getByLabel('Borrower', { exact: true }).isDisabled(), false);
  await h.tab('Packets');
  await has('Opened again after closing');

  console.log("5. the loan's page is pasted as an address");
  await h.tab('Loan file');
  await h.f.getByText('Linked papers', { exact: true }).click();
  const page = h.f.getByLabel("This loan's page: paste its address or number");
  await page.fill('https://x.example/wiki/spaces/REG/pages/98765/Loan+papers');
  await page.press('Enter');
  await h.settle();
  assert.equal(await page.inputValue(), '98765');
  console.log('  ok  98765');
  console.log('6. a suggestion shows no account number');
  await h.action('proposeLoanFieldsAction', { loan: 'L-2026-014', reason: 'Exhibition: Tides' });
  await reload();
  await h.tab('Loan file');
  await has('Fields suggested by the agent');
  assert.doesNotMatch(await h.text(), /acc-dana/);
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
