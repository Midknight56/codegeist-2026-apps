# Gallery 01 at full size: the STOP gate above the CLEAR gate, each cut from the still of the same screen (stills 01 and 07), three-step panel
# included, so the gallery and the stills cannot differ. Run from the repo root after stills.mjs: python docs/evidence/made-by/compose-gallery-01.py
from PIL import Image, ImageDraw, ImageFont
S = 'docs/submission/made-by/stills/'
stop = Image.open(S + '01-gate-stop.png').convert('RGB')
clear = Image.open(S + '07-gate-clear.png').convert('RGB')
W, H, INNER = 1500, 940, 1160
out = Image.new('RGB', (W, H), (10, 10, 12))
d = ImageDraw.Draw(out)
font = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 30)

def band(y, text):
    d.rectangle([0, y, W, y + 48], fill=(215, 168, 70))
    d.text(((W - INNER) // 2, y + 6), text, font=font, fill=(12, 12, 14))
    return y + 50

def part(y, src, box):
    cut = src.crop(box)
    cut = cut.resize((INNER, round(cut.height * INNER / cut.width)), Image.LANCZOS)
    out.paste(cut, ((W - INNER) // 2, y))
    return y + cut.height + 2

y = band(0, 'Build 0.41: it cannot go out yet.')
y = part(y, stop, (268, 104, 1652, 540))
y = part(y, stop, (268, 620, 1652, 748))
y = band(y + 4, 'Build 0.42: nothing stops it.')
y = part(y, clear, (110, 218, 1810, 582))
y = part(y, clear, (110, 680, 1810, 830))
print('used height', y, 'of', H)
assert y <= H
out.save(S + 'gallery-stop-and-clear.png')
