// A person's own first file, on the app's own screens: the first form of a new site asks for the hours of the maker's
// letter before the file, so the first answer is a verdict. Seven readings at 12 degrees, then back to 5. The hours typed are for the picture.
// Run from the repo root: node docs/evidence/cold-verdict/shoot-own-file.mjs
// Writes docs/submission/cold-verdict/stills/own-file-one-press.png
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { harness } from '../../../apps/made-by/test/harness.mjs';

const root = resolve(import.meta.dirname, '..', '..', '..');
const work = mkdtempSync(join(tmpdir(), 'own-'));
const rows = ['Date,Time,Temperature C'];
for (let i = 0; i < 24; i++) {
  const m = i * 30;
  rows.push(`2026-04-01,${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 === 0 ? '00' : '30'}:00,${m >= 240 && m < 420 ? 12 : 5}`);
}
const h = await harness(join(root, 'apps', 'cold-verdict'), { viewport: { width: 820, height: 1400 }, scale: 2 });
const clip = async (name, from, to) => {
  const a = await h.f.locator(from).first().boundingBox();
  const b = await h.f.locator(to).first().boundingBox();
  const file = join(work, `${name}.png`);
  await h.page.screenshot({ path: file, clip: { x: a.x - 6, y: a.y - 6, width: a.width + 12, height: b.y + b.height - a.y + 12 } });
  return file;
};
try {
  await h.press('Judge a file');
  await h.f.getByLabel('Hours allowed above 8 degrees').fill('48');
  await h.f.getByLabel('The letter or label these hours are from').fill("Maker's letter of 3 February");
  const box = await h.f.locator('.quick').boundingBox();
  const asked = join(work, 'asked.png');
  await h.page.screenshot({ path: asked, clip: { x: box.x - 6, y: box.y - 6, width: box.width + 12, height: box.height + 12 } });
  await h.press(/^Accept as [^.]+$/);
  await h.settle();
  await h.f.getByPlaceholder('Lot number').fill('L-77');
  await h.f.getByPlaceholder('What is this record').fill('Delivery to the clinic');
  await h.f.locator('input[type=file]').setInputFiles({ name: 'my_logger.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n') + '\n') });
  await h.settle();
  const answered = await clip('answered', '.head', '.verdict');
  const said = (await h.text('.verdict')).replace(/\s+/g, ' ');
  if (!/Release/.test(said)) throw new Error(`not a verdict: ${said}`);
  const out = join(root, 'docs', 'submission', 'cold-verdict', 'stills', 'own-file-one-press.png');
  const made = spawnSync('python', ['-I', '-c', `
import sys
from PIL import Image, ImageDraw, ImageFont
top, bottom, out = sys.argv[1], sys.argv[2], sys.argv[3]
c = Image.new('RGB', (1500, 2200), (243, 248, 251))
d = ImageDraw.Draw(c)
big = ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf', 46)
mid = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 30)
small = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 25)
ink, mut = (16, 34, 46), (61, 83, 101)
d.text((50, 25), 'Your own file: the first answer is a verdict', font=big, fill=ink)
d.text((50, 88), 'The first form of a new site asks for the hours of the maker. The app proposes no number of its own.', font=small, fill=mut)
y = 140
for path, title in ((top, '1. Before the file: type the hours and name the letter'), (bottom, '2. Choose the file: it is judged')):
    d.text((50, y), title, font=mid, fill=ink)
    y += 46
    im = Image.open(path).convert('RGB')
    s = 1200 / im.width
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    d.rectangle((48, y - 2, 50 + im.width + 2, y + im.height + 2), outline=(211, 225, 234), width=2)
    c.paste(im, (50, y))
    y += im.height + 28
c = c.crop((0, 0, 1500, y + 20))
c.save(out)
`, asked, answered, out], { encoding: 'utf8' });
  if (made.status !== 0) throw new Error(made.stderr);
  console.log('written', out);
  console.log(said);
} finally {
  await h.close();
}
