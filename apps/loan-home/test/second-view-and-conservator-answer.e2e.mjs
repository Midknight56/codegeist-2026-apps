// The real screens and server code, with the site's answers stood in.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app, { jira: (u) => {
  if (u.includes('/project/search')) return { values: [{ key: 'CON', name: 'Conservation' }] };
  if (u.includes('/project/CON')) return { issueTypes: [{ id: '1', name: 'Task', subtask: false }] };
  if (u.includes('?fields=status')) return { fields: { status: { name: 'Done' } } };
  if (u.endsWith('/rest/api/3/issue')) return { key: 'CON-4' };
  return {};
} });
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
const openObject = async (number) => {
  if (await h.f.getByRole('button', { name: 'All objects' }).count()) await h.press('All objects');
  await h.f.locator('.otag', { hasText: number }).first().click();
  await h.settle();
};
let failed = false;
try {
  await h.press('Load loan L-2026-014');

  console.log('1. a second view of an object, and a mark put right');
  await h.tab('Objects');
  await openObject('HM-007');
  await h.f.getByLabel('Name of another view').fill('Back');
  await h.press('Add a view');
  await h.press('Back');
  await has('Add a picture to place marks').catch(async () => has('Back, before it left'));
  await h.press('Front');

  console.log('2. a conservator answers, and the follow up can be looked up');
  await h.tab('Return check');
  await openObject('HM-007');
  await h.f.locator('.panel:has(h2:text-matches("New marks", "i")) select').first().selectOption('ask-conservator');
  await h.settle();
  await h.f.getByLabel('Project for the work item').first().selectOption('CON');
  await h.press('Open a work item');
  await h.settle();
  await h.press('Where does it stand?');
  await has('It is Done.');
  await h.f.getByLabel('What the conservator said').first().fill('Old damage, missed.');
  await h.press('It was there before');
  await has('The conservator said: "Old damage, missed."');

  console.log('3. the packet with its pictures goes onto a work item');
  await h.tab('Packets');
  await h.f.getByLabel('Work item for the packet').fill('con-4');
  await h.press('Attach the packet');
  await has('Attached return-packet-L-2026-014.html to CON-4.');
  const sent = await h.f.locator('body').evaluate(() => window.__attached);
  assert.ok(sent.u.endsWith('/issue/CON-4/attachments') && sent.text.includes('data:image/jpeg') && sent.text.includes('Old damage'), 'the file holds the pictures and the words');

  console.log('4. many objects from a list, on a loan of your own with its own check');
  await h.tab('Loans');
  await h.press('Start another loan');
  await h.tab('Objects');
  await h.f.getByLabel('List of objects').fill('Number,Description,Crate\nA-1,Blue jug,C-1\nA-2,Oak box,C-1');
  await h.press('Add from the list');
  await has('Added 2 objects.');
  await h.tab('Settings');
  await h.f.getByLabel('What your own check needs').fill('Courier booked');
  await h.press('Add the check');
  await h.tab('Loan file');
  await has('Courier booked, before Sent');

  console.log('5. the dates of a loan on its way show, and one becomes a work item');
  const ref = (await h.invoke('getState')).loans.at(-1).reference;
  const loan = (await h.invoke('getState', { ref })).loan;
  await h.invoke('saveLoan', { loan: { ...loan, status: 'agreed', reason: 'x', start: '2026-12-01', end: '2027-01-01', approvedBy: 'a', approvalDate: '2026-12-01', insurance: { kind: 'insurance', ref: 'P', date: '2026-12-01', renewal: '2026-12-20' } }, base: loan.rev });
  await h.tab('Loans');
  await h.f.locator('button.card', { hasText: ref }).click();
  await h.settle();
  await h.tab('Loans');
  await has('Insurance or indemnity renewal');
  await h.f.getByLabel('Project for dates').focus();
  await h.settle();
  await h.f.getByLabel('Project for dates').selectOption('CON');
  await h.press('Open a work item');
  await has('CON-4');

  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
