"""Make one Marketplace highlight (1840x900) and its crop (580x330) from two side by side real captures.

The two captures are the left and right half of one screen of the app, taken at native pixels. They are joined,
scaled to 900 high, and the sides are filled with the app's own background colour up to 1840 wide. Nothing inside
the app's area is drawn over. The crop is cut from the joined picture at native pixels, in the 580:330 shape.

  python tools/listing-pics.py <left.png> <right.png> <out_dir> <n> <crop_x> <crop_y> <crop_w> [bottom] [top]
"""
import sys
from PIL import Image

left, right, out, n = sys.argv[1:5]
cx, cy, cw = map(int, sys.argv[5:8])
bottom = int(sys.argv[8]) if len(sys.argv) > 8 else None
top = int(sys.argv[9]) if len(sys.argv) > 9 else 0
a, b = Image.open(left).convert('RGB'), Image.open(right).convert('RGB')
if top:
    a, b = a.crop((0, top, a.width, a.height)), b.crop((0, top, b.width, b.height))
    bottom = bottom - top if bottom else None
h = min(a.height, b.height) if bottom is None else bottom
j = Image.new('RGB', (a.width + b.width, h))
j.paste(a.crop((0, 0, a.width, h)), (0, 0))
j.paste(b.crop((0, 0, b.width, h)), (a.width, 0))
bg = a.getpixel((4, 4))
w = round(j.width * 900 / j.height)
scaled = j.resize((w, 900), Image.LANCZOS)
if w > 1840:
    x0 = (w - 1840) // 2
    hi = scaled.crop((x0, 0, x0 + 1840, 900))
else:
    hi = Image.new('RGB', (1840, 900), bg)
    hi.paste(scaled, ((1840 - w) // 2, 0))
hi.save(f'{out}/highlight-{n}.png')
ch = round(cw * 330 / 580)
crop = j.crop((cx, cy, cx + cw, cy + ch)).resize((580, 330), Image.LANCZOS)
crop.save(f'{out}/crop-{n}.png')
for f in (f'{out}/highlight-{n}.png', f'{out}/crop-{n}.png'):
    print(f, Image.open(f).size)
print('joined', j.size, 'scaled width', w, 'background', bg)
