// The three Marketplace highlight pictures (1840 by 900): the real screens and server code, Presentation view on.
// Every card is whole in the picture: the window grows to the card named. Run: node apps/loan-home/test/highlights.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(app, '..', '..', 'docs', 'submission', 'loan-home');
const h = await harness(app, { viewport: { width: 1472, height: 720 }, scale: 2 });
const fit = 'import sys\nfrom PIL import Image\nImage.open(sys.argv[1]).convert("RGB").resize((1840, 900), Image.LANCZOS).save(sys.argv[1])';
const shot = async (n, last) => {
  await h.page.setViewportSize({ width: 1472, height: 720 });
  await h.f.locator('body').evaluate((b) => { b.ownerDocument.activeElement?.blur(); b.ownerDocument.defaultView.scrollTo(0, 0); });
  await h.page.waitForTimeout(500);
  const box = last ? await last().boundingBox() : null;
  const height = box ? Math.max(720, Math.ceil(box.y + box.height + 12)) : 720;
  await h.page.setViewportSize({ width: Math.round((height * 1840) / 900), height });
  await h.page.mouse.move(2, 2);
  await h.page.waitForTimeout(700);
  const file = join(out, 'listing', `highlight-${n}.png`);
  await h.page.screenshot({ path: file });
  execFileSync('python', ['-c', fit, file]);
  copyFileSync(file, join(out, 'marketplace', `highlight-${n}.png`));
};
try {
  await h.invoke('loadSample');
  await h.invoke('saveSettings', { settings: { presentation: true } });
  await h.f.locator('body').evaluate(() => location.reload());
  await h.page.waitForTimeout(900);
  await h.tab('Return check');
  await h.f.locator('.otag', { hasText: 'HM-007' }).first().click();
  await h.settle();
  await shot(1);
  await h.tab('Loans');
  await shot(2);
  await h.tab('Packets');
  await h.f.getByRole('combobox').first().selectOption('HM-007');
  await h.f.locator('.pic img.photo').first().waitFor({ timeout: 8000 });
  await shot(3, () => h.f.locator('.panel.paper'));
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('3 highlight pictures written');
} finally {
  await h.close();
}
