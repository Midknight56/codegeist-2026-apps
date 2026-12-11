// Walks JUDGES.md with the real screens and server code and checks every "Expect" line.
// Run: npm run e2e:judges -w @cg/app-loan-home
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS;
const posted = [];
const h = await harness(app, { jira: (u) => {
  if (u.includes('/project/search')) return { values: [{ key: 'CON', name: 'Conservation' }] };
  if (u.includes('/project/CON')) return { issueTypes: [{ id: '1', name: 'Task', subtask: false }] };
  if (u.endsWith('/rest/api/3/issue')) { posted.push(u); return { key: 'CON-1' }; }
  return {};
} });
let failed = false;
const has = async (expected, where = 'body') => {
  const t = await h.text(where);
  assert.ok(t.toLowerCase().includes(expected.toLowerCase()), `expected "${expected}" in: ${t.slice(0, 900)}`);
  console.log('  ok  ' + expected);
};
const shot = async (name) => { if (SHOTS) await h.page.screenshot({ path: join(SHOTS, name) }); };
const openObject = async (number) => {
  if (await h.f.getByRole('button', { name: 'All objects' }).count()) await h.press('All objects');
  await h.f.locator('.otag', { hasText: number }).first().click();
  await h.settle();
};
try {
  console.log('1. load the sample');
  await h.press('Load loan L-2026-014');
  await has('12 objects. 37 marks at departure. At return: 34 as before, 1 changed, 2 new. 5 are not yet accounted for.');
  await has('It cannot close yet');
  await shot('loan-board.png');

  console.log('2. try to close');
  await h.tab('Loan file');
  await h.f.locator('details.panel.fold', { hasText: 'The loan file' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.locator('details.panel.fold', { hasText: 'Papers of this loan' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.press('Close the loan');
  await has('5 marks are not accounted for', '.panel.warn');

  console.log('3. the return check, object by object');
  await h.tab('Return check');
  const numbers = await h.f.locator('.otag .no').allInnerTexts();
  for (const n of numbers) {
    await openObject(n);
    const line = await h.text('.head p.muted');
    if (line.includes('not yet accounted')) {
      const marks = await h.f.locator('table.grid select').count();
      console.log(`     ${n}: ${line} (selects ${marks})`);
    }
  }
  await openObject('HM-007');
  await shot('loan-return-007.png');
  console.log('     HM-007 old marks:', await h.f.locator('.panel:has(h2:text-matches("Old marks", "i")) tbody tr').count(), 'new:', await h.text('.panel:has(h2:text-matches("New marks", "i")) h2'));
  for (const n of numbers) {
    await openObject(n);
    for (let pass = 0; pass < 3; pass++) {
      for (const sel of await h.f.locator('table.grid select:not([aria-label])').all()) {
        const v = await sel.inputValue();
        const options = await sel.locator('option').evaluateAll((o) => o.map((x) => x.value));
        if (v === 'not-yet-seen') await sel.selectOption('as-before');
        else if (v === '') await sel.selectOption(options.includes('happened-on-loan') ? 'happened-on-loan' : options.find((x) => x && !x.includes('conservator')));
        await h.page.waitForTimeout(80);
      }
    }
  }
  await openObject('HM-007');
  await h.f.getByLabel('Project for the work item').first().selectOption('CON');
  await h.press('Open a work item');
  await has('Work item CON-1.');
  assert.equal(posted.length, 1, 'one work item was made');
  await h.tab('Loans');
  await has('Every mark is accounted for.');
  await has('Ready to close');
  assert.ok(!(await h.text('button.card')).includes('to account for'), 'the card agrees with the count');
  await h.tab('Loan file');
  await h.f.locator('details.panel.fold', { hasText: 'The loan file' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.locator('details.panel.fold', { hasText: 'Papers of this loan' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.press('Close the loan');
  const after = await h.text();
  console.log('     after close:', after.includes('Step: Closed') ? 'Closed' : await h.text('.panel.warn'));

  console.log('4. remove the sample');
  await h.tab('Settings');
  await h.press('Remove the sample');
  await has('Removed 1 loan and 12 objects. Nothing else was touched.');

  console.log('5. a loan of your own, to Closed');
  await h.f.locator('details.own').evaluate((d) => { d.open = true; });
  await h.press('Start a loan');
  await has('This loan has no objects yet');
  await h.f.getByRole('button', { name: 'Add objects' }).waitFor({ timeout: 8000 });
  await h.tab('Objects');
  await h.f.getByPlaceholder('Object number').fill('1');
  await h.f.getByPlaceholder('What it is').fill('Blue jug');
  await h.press('Add');
  await openObject('1');
  await h.press('Record the condition check');
  await has('Checked before it left by Dana Lee');
  await h.tab('Loan file');
  await h.f.locator('details.panel.fold', { hasText: 'The loan file' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.locator('details.panel.fold', { hasText: 'Papers of this loan' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  const field = async (label, value) => { await h.f.getByLabel(label, { exact: true }).fill(value); await h.page.waitForTimeout(80); };
  const today = new Date().toISOString().slice(0, 10);
  await field('Reason', 'A summer show');
  await field('Begin date', today);
  await field('End date', '2027-06-01');
  await field('Approved by', 'Dana Lee');
  await field('Approved on', today);
  await h.press('Move to Agreed');
  await field('Agreement signed by the lender', today);
  await field('Agreement signed by the borrower', today);
  await field('Insurance or indemnity reference', 'POL-1');
  await h.press('Move to Ready to send');
  await field('Dispatch date', today);
  await h.f.getByLabel('Travelling report made').check();
  await h.press('Move to Sent');
  await h.press('Move to On loan');
  await field('Receipt date', today);
  await h.tab('Return check');
  await openObject('1');
  await h.press('Record the return check');
  await h.tab('Loan file');
  await h.f.locator('details.panel.fold', { hasText: 'The loan file' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.locator('details.panel.fold', { hasText: 'Papers of this loan' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.press('Move to Returned');
  await h.f.getByLabel('Costs settled').check();
  await h.tab('Loan file');
  await h.f.locator('details.panel.fold', { hasText: 'The loan file' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.locator('details.panel.fold', { hasText: 'Papers of this loan' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.press('Close the loan');
  await has('Step: Closed');
  await shot('loan-own-closed.png');

  console.log('6. a second loan beside the closed one');
  await h.tab('Loans');
  await h.press('Start another loan');
  await has('Step: Requested');
  await h.tab('Loans');
  assert.equal(await h.f.locator('button.card').count(), 2, 'both loans are on the board');
  await shot('loan-two.png');

  console.log('weekly personal data step');
  await h.invoke('saveDelegates', { add: { accountId: 'acc-gone', name: 'Gone Person' } });
  assert.ok((await h.invoke('getState')).viewer.delegates.some((d) => d.accountId === 'acc-gone'), 'the named person is stored');
  await h.weekly(['acc-gone']);
  assert.ok(!(await h.invoke('getState')).viewer.delegates.some((d) => d.accountId === 'acc-gone'), 'the closed account is erased');
  console.log('  ok  a closed account is erased by the weekly step');

  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
  await shot('loan-fail.png');
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
