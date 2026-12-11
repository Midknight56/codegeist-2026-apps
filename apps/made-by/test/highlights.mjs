// The three Marketplace highlight pictures (1840 by 900): the real screens and server code, Presentation view on.
// The window is sized so the last card shown is whole. Run: node apps/made-by/test/highlights.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from './harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(app, '..', '..', 'docs', 'submission', 'made-by');
const h = await harness(app, { viewport: { width: 1472, height: 720 }, scale: 2 });
const fit = 'import sys\nfrom PIL import Image\nImage.open(sys.argv[1]).convert("RGB").resize((1840, 900), Image.LANCZOS).save(sys.argv[1])';
/** `last` is the card that must be whole; the window grows until it is */
const shot = async (n, last) => {
  await h.page.setViewportSize({ width: 1472, height: 720 });
  await h.f.locator('body').evaluate((b) => { b.ownerDocument.activeElement?.blur(); b.ownerDocument.defaultView.scrollTo(0, 0); });
  await h.page.waitForTimeout(300);
  const box = await last().boundingBox();
  const height = Math.max(640, Math.ceil(box.y + box.height + 8));
  await h.page.setViewportSize({ width: Math.round((height * 1840) / 900), height });
  await h.page.mouse.move(2, 2);
  await h.page.waitForTimeout(500);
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
  await shot(1, () => h.f.locator('.panel', { hasText: "Drop the build's file list" }));
  await h.tab('Assets');
  await h.press(/^Made with AI \d+/);
  await shot(2, () => h.f.locator('table.grid tbody tr').nth(5));
  await h.tab('The roll');
  await h.press('Add all 7');
  await h.tab('The gate');
  await h.press(/file list of build 0\.42/);
  await h.settle();
  await h.tab('Outputs');
  await h.press('Play the credits');
  await h.page.setViewportSize({ width: 1472, height: 720 });
  await h.page.waitForTimeout(11000);
  const file = join(out, 'listing', 'highlight-3.png');
  await h.page.screenshot({ path: file });
  execFileSync('python', ['-c', fit, file]);
  copyFileSync(file, join(out, 'marketplace', 'highlight-3.png'));
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('3 highlight pictures written');
} finally {
  await h.close();
}
