// Where the damage happened, a summary refused for two things, and the box on a follow up work item.
// Run: npm run e2e:templates-and-team-for-holds -w @cg/app-loan-home
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS;
const ok = (what) => console.log('  ok  ' + what);
let failed = false;
const walk = async (options, steps) => {
  const h = await harness(app, options);
  try {
    await steps(h);
    assert.deepEqual(h.errors, [], 'no errors on the page');
  } catch (e) {
    failed = true;
    console.log('FAIL:', e.message.split('\n').slice(0, 5).join(' '));
    if (SHOTS) await h.page.screenshot({ path: join(SHOTS, 'fail.png') });
  } finally {
    await h.close();
  }
};

console.log('1. the board and the packet screen');
await walk({ viewport: { width: 1152, height: 900 } }, async (h) => {
  await h.press('Load loan L-2026-014');
  const lines = await h.f.locator('.stretches .stretch').allInnerTexts();
  assert.equal(lines.length, 2);
  assert.match(lines[0].replace(/\s+/g, ' '), /While the borrower had it 2 marks: HM-007, mark 2; HM-007, N1/);
  assert.match(lines[1].replace(/\s+/g, ' '), /On the way back 1 mark: HM-003, N1/);
  ok('the board says where the damage happened, the busiest stretch first');
  await h.tab('Packets');
  await h.f.getByText('Check a summary before it is saved').click();
  await h.press(/^Try: a summary that moves the damage/);
  await h.press('Check the summary');
  const said = await h.text('.checksum');
  assert.match(said, /The text names HM-009-n4, which is not on this loan/);
  assert.match(said, /places damage on the way back, but the record places HM-007, mark 2: while the borrower had it/);
  ok('a summary is refused for the moved damage and the invented mark, in words');

  console.log('2. targets and the one main button of the return check');
  await h.tab('Return check');
  await h.f.locator('.otag', { hasText: 'HM-007' }).first().click();
  await h.settle();
  assert.deepEqual(await h.f.locator('button.primary').allInnerTexts(), ['Next open object: HM-003']);
  const low = await h.f.locator('.grid select, .journey select').evaluateAll((all) => all.map((e) => e.getBoundingClientRect().height).filter((x) => x < 40));
  assert.deepEqual(low, []);
  ok('one main button, and every choice in the tables is 40 px or taller');
});

console.log('3. the box on a follow up work item');
await walk({ context: { extension: { type: 'jira:issuePanel', issue: { key: 'CON-9' } } } }, async (h) => {
  await h.invoke('loadSample');
  const loan = (await h.invoke('getState')).loan;
  const objects = loan.objects.map((o) => (o.number !== 'HM-007' ? o : { ...o, returnCheck: { ...o.returnCheck, newMarks: o.returnCheck.newMarks.map((m) => ({ ...m, decision: 'happened-on-loan', workItem: 'CON-9' })) } }));
  await h.invoke('saveLoan', { loan: { ...loan, objects }, base: loan.rev });
  await h.f.locator('body').evaluate(() => location.reload());
  await h.page.waitForTimeout(900);
  const box = await h.text('.workbox');
  assert.match(box, /L-2026-014: HM-007, N1/);
  assert.match(box, /Appeared while the borrower had it\./);
  assert.equal(await h.f.locator('header nav').count(), 0);
  ok('the work item shows its object, its mark and when it appeared, and not the whole app');
  if (SHOTS) await h.page.screenshot({ path: join(SHOTS, 'lh-box.png') });
});

console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
