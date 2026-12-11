// The board fills its width with the objects of the loan, the
// step nobody used is not drawn, the text is larger and the first screen shows the three things to do.
// Run: npm run e2e:record-screen-and-work-item-box -w @cg/app-loan-home
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS;
const h = await harness(app, { viewport: { width: 1152, height: 800 } });
let failed = false;
const ok = (what) => console.log('  ok  ' + what);
const shot = async (name) => { if (SHOTS) await h.page.screenshot({ path: join(SHOTS, name) }); };
const size = (css) => h.f.locator(css).first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
try {
  console.log('1. the first screen');
  const steps = await h.f.locator('.path li').allInnerTexts();
  assert.equal(steps.length, 3);
  assert.match(steps[0], /before it leaves/i);
  assert.match(steps[2], /zero/i);
  ok('three things to do, ending at zero');
  await shot('start.png');

  console.log('2. the board of the loaded loan');
  await h.press('Load loan L-2026-014');
  const heads = (await h.f.locator('.steps .col h3').allInnerTexts()).map((t) => t.toLowerCase().replace(/\s+/g, ' '));
  assert.equal(heads.length, 7, heads.join(', '));
  assert.ok(!heads.includes('extended'));
  ok('seven steps: the one this loan never used is not drawn');
  assert.equal(await h.f.locator('.onboard .otag').count(), 12);
  const open = await h.f.locator('.onboard .badge.warn').allInnerTexts();
  assert.deepEqual(open, ['1 open', '4 open']);
  const wide = await h.f.locator('.onboard').first().boundingBox();
  assert.ok(wide.width > 1000, `the objects span the screen: ${wide.width}`);
  ok('all 12 objects on the board, the two with open marks flagged');
  const card = await h.f.locator('button.card').first().boundingBox();
  assert.ok(card.width > 1000, `one loan, one card across the screen: ${card.width}`);
  assert.equal(await h.f.locator('.steps button.card').count(), 0);
  ok('the one loan card fills the width under its line');
  assert.ok(await size('body') >= 17, `body ${await size('body')}`);
  assert.ok(await size('.otag .desc') >= 14, `desc ${await size('.otag .desc')}`);
  ok('text is 17 px, small words 14 px or more');
  await shot('board.png');

  console.log('3. a tag opens that object at the return check');
  await h.f.locator('.onboard .otag', { hasText: 'HM-007' }).click();
  await h.settle();
  assert.equal(await h.f.locator('.tab.on').innerText(), 'Return check');
  assert.match(await h.text('.head'), /HM-007/);
  ok('HM-007 is open for checking');

  console.log('4. when did the damage appear?');
  const journey = () => h.text('.journey');
  // the list of looks is folded under "Details" until it is opened
  const openLooks = () => h.f.locator('details.looksfold').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  assert.match(await journey(), /N1, chip\. Appeared while the borrower had it\./);
  assert.match(await journey(), /First recorded on 2026-11-12 \(before leaving the borrower, Priya Shah\)/);
  ok('the chip on the bowl happened while the borrower had it, by name and date');
  await h.press('Next open object: HM-003');
  assert.match(await journey(), /Appeared on the way back\./);
  ok('the scratch on the painting happened on the way back');
  await openLooks();
  await h.f.getByRole('button', { name: 'Remove this look before leaving the borrower' }).click();
  await h.settle();
  assert.match(await journey(), /Appeared while the borrower had it or on the way back\./);
  ok('with one look fewer the app says less');
  await h.f.getByLabel('Checker, before leaving the borrower').fill('Priya Shah');
  await h.f.getByLabel('Date, before leaving the borrower').fill('2026-01-01');
  await h.press('Record this look');
  assert.match(await journey(), /before the check made before it left/);
  ok('a date out of order is refused with the reason');
  await h.f.getByLabel('Date, before leaving the borrower').fill('2026-11-12');
  await h.press('Record this look');
  await h.settle();
  assert.match(await journey(), /Appeared on the way back\./);
  const saved = (await h.invoke('getState')).loan.objects.find((o) => o.number === 'HM-003');
  assert.equal(saved.handovers.length, 2);
  ok('the look is saved on the server');
  await shot('journey.png');
  assert.deepEqual(h.errors ?? [], []);
} catch (e) {
  failed = true;
  console.error(e);
  await shot('fail.png');
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
