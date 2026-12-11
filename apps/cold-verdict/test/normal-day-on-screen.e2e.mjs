// What a distributor does on a normal day, on screen. Real screens and server code in a headless browser.
// Run: npm run e2e:normal-day-on-screen -w @cg/app-cold-verdict
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
let failed = false;
const step = async (name, fn) => {
  try { await fn(); console.log('  ok  ' + name); } catch (e) { failed = true; console.log('  FAIL ' + name + ': ' + String(e.message).split('\n')[0]); }
};
const users = [{ accountId: 'acc-kai', displayName: 'Kai North', accountType: 'atlassian' }];
const h = await harness(app, { jira: (u) => (u.includes('/user/search') ? users : u.includes('/project/search') ? { values: [{ key: 'QA', name: 'Quality' }] } : u.includes('/project/') ? { issueTypes: [{ id: '10', name: 'Task' }] } : u.includes('/issue') ? { key: 'QA-7' } : {}) });
const has = async (s) => { const t = await h.text(); assert.ok(t.toLowerCase().includes(s.toLowerCase()), `no "${s}" in: ${t.slice(0, 300)}`); };
const not = async (s) => assert.ok(!(await h.text()).toLowerCase().includes(s.toLowerCase()), `still "${s}"`);

await step('a hold asks for a choice, then opens a work item', async () => {
  await h.press('Load lot L-2291');
  await h.tab('Holds');
  await h.f.getByPlaceholder('Write the reason. It is kept with the record, with your name.').fill('Data covers it');
  await h.press('Record the decision');
  await has('Choose release or reject');
  await h.unfold();
  await h.f.getByLabel('Project for the work item').selectOption('QA');
  await h.unfold();
  await h.press('Open a work item');
  await has('QA-7');
});
await step('the decision shows on the tickets and the lot', async () => {
  await h.f.getByLabel('Release', { exact: true }).check();
  await h.press('Record the decision');
  await h.tab('Records');
  await has('Released');
  await h.tab('Lots');
  await has('Released');
});
await step('a second product has its own allowance', async () => {
  await h.tab('Product');
  await h.press('Add another product');
  await h.f.getByLabel('Product name').fill('Frozen reagent');
  await h.press('Add a band');
  await h.f.getByLabel('Hours of band 1').fill('5');
  await h.f.getByLabel("Source (the maker's own document)").fill('Letter FR-1');
  await h.f.getByRole('button', { name: /Save and accept/ }).click();
  await h.settle();
  await has('Frozen reagent');
});
await step('a file of a person\'s own is judged by the product they pick, and its record can be copied', async () => {
  await h.tab('Records');
  const file = join(mkdtempSync(join(tmpdir(), 'cv-')), 'mine.csv');
  writeFileSync(file, 'Date,Time,Temperature C\n2026-04-01,08:00:00,5\n2026-04-01,08:30:00,5\n2026-04-01,09:00:00,5\n');
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.getByPlaceholder('Lot number').fill('F-9');
  await h.f.getByLabel('Product of this file').selectOption('Frozen reagent');
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.locator('input[type=file]').setInputFiles(file);
  await h.settle(); await h.settle();
  await has('Release');
  await h.page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await h.f.locator('details.more').evaluate((d) => { d.open = true; });
  await h.press('Copy the record');
  assert.ok(/Copied|Select the text/.test(await h.text()), 'no feedback');
});
await step('a very large file is squeezed, kept and counted in its lot', async () => {
  await h.tab('Records');
  const rows = ['Date,Time,Temperature C'];
  for (let i = 0; i < 20000; i++) { const d = new Date(Date.UTC(2026, 3, 1) + i * 60_000).toISOString(); rows.push(`${d.slice(0, 10)},${d.slice(11, 19)},5.0`); }
  const file = join(mkdtempSync(join(tmpdir(), 'cv-')), 'big.csv');
  writeFileSync(file, rows.join('\n'));
  await h.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  await h.f.getByPlaceholder('Lot number').fill('BIG-1');
  await h.f.locator('input[type=file]').setInputFiles(file);
  await h.settle(); await h.settle(); await h.settle();
  const kept = (await h.invoke('getState')).tickets.find((x) => x.fileName === 'big.csv');
  assert.ok(kept?.hasText, 'the file is kept');
  assert.ok(!(await h.text()).includes('judged now and not saved'), 'no warning');
});
await step('the company can be named and a person added by name', async () => {
  await h.tab('Settings');
  await h.f.getByLabel('Company name').fill('Coldco');
  await h.press('Save the name');
  await has('Coldco');
  await h.f.getByLabel('Find a person by name').fill('kai');
  await h.press('Find');
  await h.press('Add Kai North');
  await has('Kai North');
});
await step('no dead buttons', async () => {
  await h.tab('Product');
  await not('Read a letter for me');
});
await step('no page errors', async () => assert.deepEqual(h.errors, []));
await h.close();
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
