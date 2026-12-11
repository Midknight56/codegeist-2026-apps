// The Holds screen, a renamed product, the look ahead, the record on a work item, and the box on a work item.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
// two columns of numbers and no unit named: the file is not judged until a person says which column is which
const odd = ['Stamp;Probe 1;Probe 2', ...Array.from({ length: 6 }, (_, i) => `2026-04-0${i + 1} 08:00:00;5.${i};21.${i}`)].join('\n');
const jira = (u) => {
  if (u.includes('/attachment/content/')) return odd;
  if (u.includes('/issue/GOODS-9?')) return { fields: { attachment: [{ id: '1', filename: 'probe.csv', size: 200 }] } };
  if (u.endsWith('/issue')) return { key: 'QA-5' };
  if (u.includes('/project/search')) return { values: [{ key: 'QA', name: 'Quality' }] };
  if (u.includes('/project/')) return { issueTypes: [{ id: '1', name: 'Task' }] };
  return {};
};
let failed = false;
let h = await harness(app, { jira });
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
const reload = async () => { await h.f.locator('body').evaluate(() => location.reload()); await h.page.waitForTimeout(800); };
try {
  console.log('1. the Holds screen opens on the hold, with radios of their own size');
  await h.invoke('loadSample');
  await reload();
  await h.tab('Holds');
  await has('76 of 72 allowed hours used');
  assert.match(await h.f.locator('main .panel h2').first().innerText(), /NWD-103/);
  const box = await h.f.getByRole('radio', { name: 'Release' }).boundingBox();
  assert.ok(box.width <= 30, `radio is ${box.width} px wide`);
  console.log(`  ok  radio is ${box.width} px wide`);
  if (process.env.SHOTS) await h.page.screenshot({ path: `${process.env.SHOTS}/holds.png` });

  console.log('2. a renamed product keeps its records at once');
  await h.tab('Product');
  await h.f.getByLabel('Product name').fill('Vial renamed');
  await h.press(/^Save and accept/);
  await h.settle();
  await h.tab('Records');
  await has('76 of 72 allowed hours used');
  assert.doesNotMatch(await h.text('table.tickets'), /No allowance/);

  console.log('3. the look ahead and the accepted versions');
  await h.tab('Lot');
  await h.f.getByLabel('Hours of the next trip').fill('5');
  await h.f.getByLabel('Temperature of the next trip').fill('10');
  await has('81 of 72 allowed hours used');
  if (process.env.SHOTS) await h.page.screenshot({ path: `${process.env.SHOTS}/lots.png` });
  await h.tab('Method');
  await has('Accepted versions');
  await has('Vial renamed');

  console.log('4. one lot field for both ways in, and the record goes to the work item');
  await h.tab('Records');
  assert.equal(await h.f.getByLabel('Lot', { exact: false }).filter({ has: h.f.locator('xpath=self::input') }).count(), 1);
  await h.tab('Holds');
  await h.unfold();
  await h.f.getByLabel('Project for the work item').selectOption('QA');
  await h.unfold();
  await h.press('Open a work item');
  await h.settle();
  await h.tab('Records');
  await h.f.locator('table.tickets tbody tr', { hasText: 'NWD-103' }).click();
  await h.settle();
  await h.f.locator('details.more').evaluate((d) => { d.open = true; });
  await h.press('Write the record on QA-5');
  await has('Written on QA-5.');
  assert.deepEqual(h.errors, [], 'no errors on the page');
  await h.close();

  console.log('5. the box on a work item starts the app, offers the files and asks for the columns');
  h = await harness(app, { jira, context: { extension: { type: 'jira:issuePanel', issue: { key: 'GOODS-9' } } } });
  await has('Cold Verdict is not set up here yet.');
  await h.press('Start Cold Verdict here');
  await h.settle();
  await h.f.getByLabel('Lot of the file').fill('P-1');
  await h.press('Judge probe.csv');
  await h.settle(); await h.settle();
  await has('Say which column is which.');
  if (process.env.SHOTS) await h.page.screenshot({ path: `${process.env.SHOTS}/panel-mapper.png` });
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 4).join(' '));
} finally {
  await h.close().catch(() => undefined);
}
process.exit(failed ? 1 : 0);
