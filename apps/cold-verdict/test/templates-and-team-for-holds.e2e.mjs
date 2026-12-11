// A template gives bands and no limits, and a hold already names the team that takes the product's holds.
// Run: npm run e2e:templates-and-team-for-holds -w @cg/app-cold-verdict
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS;
const ok = (what) => console.log('  ok  ' + what);
let failed = false;
const h = await harness(app, { viewport: { width: 1152, height: 900 }, jira: (u) => {
  if (u.includes('/project/search')) return { values: [{ key: 'QA', name: 'Quality' }] };
  if (u.includes('/project/QA')) return { issueTypes: [{ id: '1', name: 'Task', subtask: false }] };
  if (u.endsWith('/rest/api/3/issue')) return { key: 'QA-1' };
  return {};
} });
try {
  console.log('1. a template gives the shape and no limits');
  await h.press('Load lot L-2291');
  await h.tab('Product');
  await h.press('Vaccine with a cold side allowance');
  assert.equal(await h.f.getByLabel('Hours of band 1').inputValue(), '');
  assert.equal(await h.f.getByLabel('Up to, band 1').inputValue(), '25');
  assert.match(await h.text(), /A shape gives the bands only/);
  await h.press(/^Save and accept/);
  assert.match(await h.text('.errline'), /has no hours/);
  ok('the bands are there, the hours are not, and it cannot be accepted');
  if (SHOTS) await h.page.screenshot({ path: join(SHOTS, 'cv-template.png') });

  console.log('2. the team that takes the holds of a product');
  await h.f.locator('label', { hasText: 'Product' }).locator('select').first().selectOption('Cold chain vial 10 mL');
  await h.settle();
  await h.f.getByLabel('Team that takes its holds').fill('Cold store team');
  await h.press(/^Save and accept/);
  await h.settle();
  await h.tab('Holds');
  assert.equal(await h.f.getByLabel('Team named on the work item').inputValue(), 'Cold store team');
  ok('the hold already names it');
  await h.unfold();
  await h.f.getByLabel('Project', { exact: true }).selectOption('QA').catch(async () => { await h.f.locator('label', { hasText: 'Project' }).locator('select').first().selectOption('QA'); });
  await h.unfold();
  await h.press('Open a work item');
  await h.settle();
  const sent = h.calls.includes('openHoldItem');
  assert.ok(sent, 'the work item was asked for');
  assert.match(await h.text(), /QA-1/);
  ok('and the work item is opened');
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('PASS');
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 5).join(' '));
  if (SHOTS) await h.page.screenshot({ path: join(SHOTS, 'fail.png') });
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
