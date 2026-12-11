"""Puts the two raw pictures check-this-before (90) and check-this-after (91) side by side with a caption each, as stills/17-check-this-fixed.png.
Run after the My Year stills: python tools/compose-check-this-bz.py"""
import os
from PIL import Image, ImageDraw, ImageFont
D = 'docs/submission/my-year/stills'
a, b = Image.open(f'{D}/90-check-this-before.png'), Image.open(f'{D}/91-check-this-after.png')
F = 'C:/Windows/Fonts/'
head = ImageFont.truetype(F + 'palab.ttf', 40)
small = ImageFont.truetype(F + 'segoeui.ttf', 26)
def crop_text(im):
    # the picture is the draft panel; keep the sentence block: from the top of the textarea down to the end of the sentence row
    w, h = im.size
    return im
a, b = crop_text(a), crop_text(b)
W = 960
a = a.resize((W, int(a.height * W / a.width)))
b = b.resize((W, int(b.height * W / b.width)))
H = max(a.height, b.height) + 170
im = Image.new('RGB', (2 * W + 60, H), '#f7f1e1')
d = ImageDraw.Draw(im)
d.text((20, 18), 'Before: the work does not say who built it', font=head, fill='#9d2a22')
d.text((W + 60, 18), 'After: the person says it is theirs, in their words', font=head, fill='#2b6a3f')
d.text((20, 78), 'The check says "Needs a look" and why.', font=small, fill='#575345')
d.text((W + 60, 78), 'The same line with (my words): every reader sees whose claim it is.', font=small, fill='#575345')
im.paste(a, (0, 130))
im.paste(b, (W + 60, 130))
im.save(f'{D}/17-check-this-fixed.png')
print('saved 17-check-this-fixed.png', im.size)
