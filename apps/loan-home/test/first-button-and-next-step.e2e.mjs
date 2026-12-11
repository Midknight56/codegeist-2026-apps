// One name for the first button, the next step on top of the loan file, folded form groups, and a
// loan that waits for its follow up work item before it closes.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
let status = { name: 'To Do', statusCategory: { key: 'new' } };
const jira = (u) => {
  if (u.includes('/project/search')) return { values: [{ key: 'QA', name: 'Quality' }] };
  if (u.includes('/project/QA')) return { issueTypes: [{ id: '1', name: 'Task', subtask: false }] };
  if (u.endsWith('/rest/api/3/issue')) return { key: 'QA-14' };
  if (u.includes('/issue/QA-14?fields=status')) return { fields: { status } };
  return {};
};
const h = await harness(app, { jira });
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
const shot = async (name) => { if (process.env.SHOTS) await h.page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
let failed = false;
try {
  console.log('1. the first button names the loan');
  await h.press('Load loan L-2026-014');

  console.log('2. the loan file starts with the next step, the key group is open and the other filled groups are folded');
  await h.tab('Loan file');
  await h.f.locator('details.panel.fold', { hasText: 'The loan file' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.locator('details.panel.fold', { hasText: 'Papers of this loan' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await has('Next step: Closed');
  await has('5 marks are not accounted for');
  const borrower = h.f.getByLabel('Borrower', { exact: true });
  assert.equal(await borrower.isVisible(), true, 'the key group (borrower and dates) is open');
  assert.equal(await h.f.getByLabel('Insurance or indemnity reference').isVisible(), false, 'a filled group is folded');
  await h.f.getByText('Insurance', { exact: true }).click();
  await h.f.getByLabel('Insurance or indemnity reference').waitFor({ timeout: 8000 });
  assert.equal(await h.f.getByText('Not used on this loan').isVisible(), false, 'the gate table is folded');
  await h.f.getByText('Every step and what it needs').click();
  await has('Not used on this loan');
  await shot('loanfile');

  console.log('3. an admin has closing wait for the work items');
  await h.tab('Settings');
  await h.f.getByRole('checkbox', { name: 'Closing waits until every follow up work item is done' }).check();
  await h.settle();
  assert.equal((await h.invoke('getState')).config.waitForItems, true);

  console.log('4. decide the marks and open one work item');
  await h.tab('Return check');
  let made = false;
  for (const number of ['HM-003', 'HM-007']) {
    if (await h.f.getByRole('button', { name: 'All objects' }).count()) await h.press('All objects');
    await h.f.getByRole('button', { name: new RegExp(number) }).first().click();
    for (let pass = 0; pass < 3; pass++) {
      for (const sel of await h.f.locator('table.grid select:not([aria-label])').all()) {
        const v = await sel.inputValue();
        if (v === 'not-yet-seen') await sel.selectOption('as-before');
        else if (v === '') {
          const options = await sel.locator('option').evaluateAll((o) => o.map((x) => x.value));
          await sel.selectOption(options.includes('happened-on-loan') ? 'happened-on-loan' : options.find((x) => x));
        }
        await h.page.waitForTimeout(80);
      }
    }
    await h.settle();
    if (!made) {
      await h.f.getByLabel('Project for the work item').first().selectOption('QA');
      await h.press('Open a work item');
      await h.settle();
      made = true;
    }
  }

  console.log('5. the loan does not close while the work item is not done');
  await h.tab('Loan file');
  await h.f.locator('details.panel.fold', { hasText: 'The loan file' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.locator('details.panel.fold', { hasText: 'Papers of this loan' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await has('Work item QA-14 is not done (To Do)');
  await h.press('Close the loan');
  await has('The loan cannot move to Closed yet: 1 thing to settle.');
  assert.equal((await h.invoke('getState')).loan.status, 'returned');

  console.log('6. it closes when the work item is done');
  status = { name: 'Done', statusCategory: { key: 'done' } };
  await h.press('Close the loan');
  await has('Closed and locked');
  await h.settle();
  const loan = (await h.invoke('getState')).loan;
  assert.equal(loan.status, 'closed');
  assert.equal(loan.waiting, undefined, 'the answer from the site is not stored');
  await shot('closed');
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
