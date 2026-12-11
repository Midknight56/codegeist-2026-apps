"""A chart (not a screen) of one real year, the middle year of REAL-YEARS.md "Three years": what a draft from the last six weeks holds beside the ten largest.
Each bar is labelled with its rank and its month, so no label repeats. Run from the repository root: python tools/chart-one-year-bz.py"""
import json
from PIL import Image, ImageDraw, ImageFont

OUT = 'docs/submission/my-year/stills/14-one-real-year-chart.png'
GROUND, PAPER, INK, TEXT, MUTED, LINE, OK, GOLD = '#f7f1e1', '#fffaf0', '#1d2f6f', '#25242a', '#575345', '#d9cfb6', '#2b6a3f', '#c8960a'
F = 'C:/Windows/Fonts/'
title = ImageFont.truetype(F + 'palab.ttf', 46)
head = ImageFont.truetype(F + 'palab.ttf', 32)
body = ImageFont.truetype(F + 'pala.ttf', 28)
small = ImageFont.truetype(F + 'segoeui.ttf', 22)
MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
# The middle year of the three in the data file: (month closed, days in progress, closed in the last six weeks), largest first.
ONE = next(y for y in json.load(open('apps/my-year/test/real-years-three.json', encoding='utf-8'))['years'] if y['pick'] == 'middle')
TEN = [(MONTH[int(t['month'][5:]) - 1], t['days'], t['lastSixWeeks']) for t in ONE['tenLargest']]
IN, HAND = ONE['ofTenLargestInLastSixWeeks'], ONE['closedInLastSixWeeks']
BIG = next(t for t in TEN if t[2])

im = Image.new('RGB', (1920, 1080), GROUND)
d = ImageDraw.Draw(im)
d.text((90, 56), f"One real year, with no name: {ONE['finished']} things finished in 2025", font=title, fill=INK)
d.text((90, 122), "A chart, not a screen. Public Apache tracker, one contributor picked by a rule, sized by the app's own code. Titles and numbers removed.", font=small, fill=MUTED)


def box(x, y, w, h, edge, wide):
    d.rectangle([x, y, x + w, y + h], fill=PAPER, outline=edge, width=2)
    d.rectangle([x, y, x + wide, y + h], fill=edge)


box(90, 190, 700, 800, LINE, 10)
d.text((130, 215), 'A draft from the last six weeks', font=head, fill=INK)
d.text((130, 268), f'{HAND} things to hand, {IN} of the 10 largest', font=body, fill=TEXT)
d.text((130, 345), 'One of the ten largest', font=body, fill=TEXT)
d.text((130, 385), f'closed {BIG[0]}, {BIG[1]} days in progress', font=small, fill=MUTED)
d.text((130, 450), f'{HAND - IN} smaller things', font=body, fill=TEXT)
d.text((130, 490), 'not among the ten largest', font=small, fill=MUTED)
d.text((130, 900), f'The other {10 - IN} of the ten are not here.', font=body, fill='#9d2a22')

box(830, 190, 1000, 800, OK, 10)
d.text((870, 215), 'The ten largest, which My Year lists', font=head, fill=INK)
top, longest = 285, TEN[0][1]
for i, (month, days, recent) in enumerate(TEN):
    y = top + i * 68
    d.text((870, y + 6), f'{i + 1}. {month[:3]}', font=body, fill=TEXT)
    d.rectangle([1050, y + 12, 1050 + max(6, int(640 * days / longest)), y + 38], fill=GOLD if recent else INK)
    d.text((1050 + max(6, int(640 * days / longest)) + 14, y + 8), f'{days} days', font=small, fill=MUTED)
d.text((870, 960), 'Gold: also in the six week draft.', font=small, fill=MUTED)
im.save(OUT)
print('saved', OUT)
