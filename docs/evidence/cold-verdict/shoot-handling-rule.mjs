// One shipment, judged twice by the app's own screens: with the hours alone, and with the handling rule of a published label
// (AJOVY: do not put it back in the fridge once out). Seven readings at 12 degrees (3.5 hours as the app counts), then back to 5.
// Run from the repo root: node docs/evidence/cold-verdict/shoot-handling-rule.mjs
// Writes docs/submission/cold-verdict/stills/hours-alone-and-the-label-rule.png
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { harness } from '../../../apps/made-by/test/harness.mjs';

const root = resolve(import.meta.dirname, '..', '..', '..');
const work = mkdtempSync(join(tmpdir(), 'rule-'));
const rows = ['Date,Time,Temperature C'];
for (let i = 0; i < 24; i++) {
  const m = i * 30;
  rows.push(`2026-04-01,${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 === 0 ? '00' : '30'}:00,${m >= 240 && m < 420 ? 12 : 5}`);
}
const h = await harness(join(root, 'apps', 'cold-verdict'), { viewport: { width: 820, height: 1200 }, scale: 2 });
const shot = async (name) => {
  const head = await h.f.locator('.head').first().boundingBox();
  const verdict = await h.f.locator('.verdict').first().boundingBox();
  const file = join(work, `${name}.png`);
  await h.page.screenshot({ path: file, clip: { x: head.x - 6, y: head.y - 6, width: head.width + 12, height: verdict.y + verdict.height - head.y + 12 } });
  return [file, (await h.text('.verdict')).replace(/\s+/g, ' ')];
};
let said;
try {
  await h.press('Judge a file');
  await h.tab('Product');
  await h.press('Label example: 7 days, not back in the fridge');
  await h.press(/^Save and accept/);
  await h.settle();
  await h.tab('Records');
  await h.f.getByPlaceholder('Lot number').fill('L-OUT');
  await h.f.getByPlaceholder('What is this record').fill('Delivery to the clinic');
  await h.f.locator('input[type=file]').setInputFiles({ name: 'out_and_back.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n') + '\n') });
  await h.settle();
  const withRule = await shot('with');
  // the same allowance with the handling rules taken off: only the hours are left
  await h.tab('Product');
  await h.f.locator('details.more').filter({ hasText: 'More limits' }).evaluate((d) => { d.open = true; });
  await h.f.getByRole('group', { name: 'Rules about handling' }).getByLabel('Not back in the fridge once out').uncheck();
  await h.f.getByLabel('Days to use it within').fill('');
  await h.press(/^Save and accept/);
  await h.settle();
  await h.tab('Records');
  if (await h.f.getByRole('button', { name: 'All records' }).count()) await h.press('All records');
  await h.f.locator('table.tickets tbody tr', { hasText: 'Delivery to the clinic' }).click();
  await h.settle();
  const hoursOnly = await shot('without');
  said = [hoursOnly[1], withRule[1]];
  if (!/Release/.test(hoursOnly[1]) || !/Hold/.test(withRule[1]) || !/6d/.test(withRule[1])) throw new Error(`not the expected pair: ${said.join(' || ')}`);
  const out = join(root, 'docs', 'submission', 'cold-verdict', 'stills', 'hours-alone-and-the-label-rule.png');
  const made = spawnSync('python', ['-I', '-c', `
import sys
from PIL import Image, ImageDraw, ImageFont
left, right, out = sys.argv[1], sys.argv[2], sys.argv[3]
c = Image.new('RGB', (1500, 1500), (243, 248, 251))
d = ImageDraw.Draw(c)
big = ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf', 46)
mid = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 30)
small = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 25)
ink, mut = (16, 34, 46), (61, 83, 101)
d.text((50, 25), 'One shipment, two answers', font=big, fill=ink)
d.text((50, 88), 'Out at 12 degrees (3.5 hours as the app counts), then back in the fridge. The label allows 7 days out, and says not to put it back.', font=small, fill=mut)
y = 140
for path, title in ((left, 'Hours alone'), (right, 'Hours and the label rule')):
    d.text((50, y), title, font=mid, fill=ink)
    y += 46
    im = Image.open(path).convert('RGB')
    s = 1200 / im.width
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    d.rectangle((48, y - 2, 50 + im.width + 2, y + im.height + 2), outline=(211, 225, 234), width=2)
    c.paste(im, (50, y))
    y += im.height + 28
d.text((50, y + 4), 'Both answers are the app on the same file and product. The rule is from the AJOVY prescribing information.', font=small, fill=mut)
c = c.crop((0, 0, 1500, y + 60))
c.save(out)
`, hoursOnly[0], withRule[0], out], { encoding: 'utf8' });
  if (made.status !== 0) throw new Error(made.stderr);
  console.log('written', out);
  console.log(said.join('\n'));
} finally {
  await h.close();
}
