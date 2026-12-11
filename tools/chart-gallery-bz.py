"""The two charts for the My Year gallery, drawn on a 1420 wide canvas with the same type sizes as the larger charts, so they read about 35 percent
larger on the 1500 by 1000 card. Data: apps/my-year/test/real-years-three.json (the one year is its middle year).
Run from the repository root: python tools/chart-gallery-bz.py"""
import json
from PIL import Image, ImageDraw, ImageFont

D = 'docs/submission/my-year/stills'
GROUND, PAPER, INK, TEXT, MUTED, LINE, OK, GOLD, BAD = '#f7f1e1', '#fffaf0', '#1d2f6f', '#25242a', '#575345', '#d9cfb6', '#2b6a3f', '#c8960a', '#9d2a22'
F = 'C:/Windows/Fonts/'
head = ImageFont.truetype(F + 'palab.ttf', 32)
body = ImageFont.truetype(F + 'pala.ttf', 28)
small = ImageFont.truetype(F + 'segoeui.ttf', 22)
MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

data = json.load(open('apps/my-year/test/real-years-three.json', encoding='utf-8'))
# One real year: the middle of the three. Month closed, days in progress, closed in the last six weeks
ONE = next(y for y in data['years'] if y['pick'] == 'middle')
TEN = [(MONTH[int(t['month'][5:]) - 1], t['days'], t['lastSixWeeks']) for t in ONE['tenLargest']]
IN = ONE['ofTenLargestInLastSixWeeks']
im = Image.new('RGB', (1420, 940), GROUND)
d = ImageDraw.Draw(im)
d.text((40, 24), f"One real year, with no name: {ONE['finished']} things finished", font=head, fill=INK)
d.text((40, 70), "Public Apache tracker, one contributor picked by a rule, sized by the app's own code.", font=small, fill=MUTED)
d.rectangle([40, 120, 480, 900], fill=PAPER, outline=LINE, width=2)
d.text((60, 140), 'The six week draft', font=head, fill=INK)
d.text((60, 190), f"{ONE['closedInLastSixWeeks']} things to hand,", font=body, fill=TEXT)
d.text((60, 226), f'{IN} of the 10 largest', font=body, fill=TEXT)
d.text((60, 840), f'The other {10 - IN} are not here.', font=body, fill=BAD)
d.rectangle([500, 120, 1380, 900], fill=PAPER, outline=OK, width=2)
d.text((520, 140), 'The ten largest, which My Year lists', font=head, fill=INK)
for i, (m, days, recent) in enumerate(TEN):
    y = 205 + i * 66
    d.text((520, y + 4), f'{i + 1}. {m}', font=body, fill=TEXT)
    w = max(6, int(560 * days / TEN[0][1]))
    d.rectangle([640, y + 10, 640 + w, y + 38], fill=GOLD if recent else INK)
    d.text((640 + w + 12, y + 8), f'{days} days', font=small, fill=MUTED)
d.text((520, 868), 'Gold: also in the six week draft.', font=small, fill=MUTED)
im.save(f'{D}/chart-one-year-1420.png')

LABEL = {'quarter': 'A quieter year', 'middle': 'A middle year', 'three quarters': 'A busier year'}
im = Image.new('RGB', (1420, 980), GROUND)
d = ImageDraw.Draw(im)
d.text((40, 24), 'Three real years, with no name', font=head, fill=INK)
d.text((40, 70), 'Public trackers, picked by a rule. Gold: closed in the six weeks before 15 December.', font=small, fill=MUTED)
for k, y in enumerate(data['years']):
    x = 40 + k * 460
    d.rectangle([x, 120, x + 440, 950], fill=PAPER, outline=LINE, width=2)
    d.text((x + 20, 138), LABEL[y['pick']], font=head, fill=INK)
    d.text((x + 20, 186), f"{y['finished']} things finished", font=body, fill=TEXT)
    n = y['ofTenLargestInLastSixWeeks']
    d.text((x + 20, 230), f"{n} of the ten largest in the", font=small, fill=BAD if n < 3 else MUTED)
    d.text((x + 20, 258), 'last six weeks', font=small, fill=BAD if n < 3 else MUTED)
    longest = max(t['days'] for t in y['tenLargest'])
    for i, t in enumerate(y['tenLargest']):
        yy = 320 + i * 58
        d.text((x + 20, yy + 4), f"{i + 1}. {MONTH[int(t['month'][5:]) - 1]}", font=small, fill=TEXT)
        w = max(6, int(190 * t['days'] / longest))
        d.rectangle([x + 100, yy + 8, x + 100 + w, yy + 34], fill=GOLD if t['lastSixWeeks'] else INK)
        d.text((x + 100 + w + 8, yy + 6), f"{t['days']} d", font=small, fill=MUTED)
im.save(f'{D}/chart-three-years-1420.png')
print('saved the two gallery charts')
