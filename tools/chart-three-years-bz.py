"""A chart (not a screen) of the three real years in apps/my-year/test/real-years-three.json: the ten largest of each, and what a draft
written from the last six weeks would have to hand. Run: python tools/chart-three-years-bz.py"""
import json
from PIL import Image, ImageDraw, ImageFont

SRC = 'apps/my-year/test/real-years-three.json'
OUT = 'docs/submission/my-year/stills/15-three-real-years.png'
GROUND, PAPER, INK, TEXT, MUTED, LINE, OK, GOLD, BAD = '#f7f1e1', '#fffaf0', '#1d2f6f', '#25242a', '#575345', '#d9cfb6', '#2b6a3f', '#c8960a', '#9d2a22'
F = 'C:/Windows/Fonts/'
title = ImageFont.truetype(F + 'palab.ttf', 46)
head = ImageFont.truetype(F + 'palab.ttf', 32)
body = ImageFont.truetype(F + 'pala.ttf', 28)
small = ImageFont.truetype(F + 'segoeui.ttf', 22)
MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
data = json.load(open(SRC, encoding='utf-8'))
LABEL = {'quarter': 'A quieter year', 'middle': 'A middle year', 'three quarters': 'A busier year'}

im = Image.new('RGB', (1920, 1080), GROUND)
d = ImageDraw.Draw(im)
d.text((90, 50), 'Three real years, with no name', font=title, fill=INK)
d.text((90, 114), "A chart, not a screen. Public Apache trackers, picked by a rule (the quarter, the middle and three quarters of the order by things finished), sized by the app's own code.", font=small, fill=MUTED)
d.text((90, 146), 'Gold: closed in the six weeks before 15 December, which is all a review written from recent weeks would have to hand.', font=small, fill=MUTED)
W, GAP, X0, Y0 = 560, 40, 90, 200
for k, y in enumerate(data['years']):
    x = X0 + k * (W + GAP)
    d.rectangle([x, Y0, x + W, Y0 + 830], fill=PAPER, outline=LINE, width=2)
    d.rectangle([x, Y0, x + 10, Y0 + 830], fill=INK)
    d.text((x + 34, Y0 + 20), LABEL[y['pick']], font=head, fill=INK)
    d.text((x + 34, Y0 + 70), f"{y['finished']} things finished in 2025", font=body, fill=TEXT)
    d.text((x + 34, Y0 + 110), f"{y['closedInLastSixWeeks']} of them in the last six weeks", font=small, fill=MUTED)
    n = y['ofTenLargestInLastSixWeeks']
    d.text((x + 34, Y0 + 146), f"{n} of the ten largest in the last six weeks", font=small, fill=BAD if n < 3 else MUTED)
    longest = max(t['days'] for t in y['tenLargest'])
    for i, t in enumerate(y['tenLargest']):
        yy = Y0 + 215 + i * 58
        recent = t['lastSixWeeks']
        d.text((x + 34, yy + 4), f"{i + 1}. {MONTH[int(t['month'][5:]) - 1]}", font=small, fill=TEXT)
        w = max(6, int((W - 280) * t['days'] / longest))
        d.rectangle([x + 120, yy + 8, x + 120 + w, yy + 34], fill=GOLD if recent else INK)
        d.text((x + 120 + w + 12, yy + 6), f"{t['days']} days", font=small, fill=MUTED)
    d.text((x + 34, Y0 + 795), 'The ten largest, largest first', font=small, fill=MUTED)
im.save(OUT)
print('saved', OUT)
