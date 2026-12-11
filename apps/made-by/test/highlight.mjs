// The first Marketplace highlight (1840x900) and its crop (580x330), from the screens as they are built now, on the example game.
// Headless, no window, no sound. Run: node apps/made-by/test/highlight.mjs
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { harness } from './harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const docs = join(app, '..', '..', 'docs', 'submission', 'made-by');
const h = await harness(app, { viewport: { width: 1120, height: 548 }, scale: 1840 / 1120 });
try {
  await h.press(/^Load Lanternfall/);
  await h.tab('The gate');
  // the frame starts at the app's name; the stamp must be whole inside it
  const stamp = await h.f.locator('.stamp').first().boundingBox();
  if (stamp.y + stamp.height > 540) throw new Error(`the stamp is cut: it ends at ${Math.round(stamp.y + stamp.height)} of 548`);
  const file = join(docs, 'listing', 'highlight-1.png');
  await h.page.screenshot({ path: file });
  const guide = await h.f.locator('.panel.guide').first().boundingBox();
  const k = 1840 / 1120;
  execFileSync('python', ['-I', '-c', [
    'import sys', 'from PIL import Image',
    'f, x, y, c = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]',
    "im = Image.open(f).convert('RGB').resize((1840, 900), Image.LANCZOS); im.save(f)",
    // a wider area, shrunk, so no line of words is cut in half
    // it starts at the top of the box; what runs past the foot of the picture is filled with the page colour
    'w, h = 1170, 666; x = max(0, min(x, 1840 - w))',
    "page = Image.new('RGB', (w, h), (10, 10, 12)); page.paste(im.crop((x, y, x + w, min(900, y + h))), (0, 0))",
    'page.resize((580, 330), Image.LANCZOS).save(c)',
  ].join('\n'), file, String(Math.round((guide.x - 8) * k)), String(Math.round((guide.y - 8) * k)), join(docs, 'listing', 'crop-1.png')]);
  copyFileSync(file, join(docs, 'marketplace', 'highlight-1.png'));
  if (h.errors.length) throw new Error(h.errors.join(' | '));
  console.log('highlight-1, crop-1 and the marketplace copy written');
} finally {
  await h.close();
}
