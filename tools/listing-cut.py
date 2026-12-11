"""Cut a Marketplace highlight (1840x900) and its crop (580x330) from a real Jira screenshot.
Usage: python cut.py <src.jpg> <out_dir> <n> <hx0> <hy0> <hx1> <cx0> <cy0> <cx1>
The highlight box starts at (hx0, hy0), is hx1-hx0 wide, and its height follows the 1840:900 shape.
The crop box works the same with the 580:330 shape. Both are scaled with Lanczos and saved as PNG."""
import sys
from PIL import Image

src, out, n = sys.argv[1], sys.argv[2], sys.argv[3]
hx0, hy0, hx1, cx0, cy0, cx1 = map(int, sys.argv[4:10])
im = Image.open(src).convert('RGB')
W, H = im.size

def cut(x0, y0, x1, w, h):
    bw = x1 - x0
    bh = round(bw * h / w)
    if y0 + bh > H:
        y0 = max(0, H - bh)
    box = (x0, y0, x1, y0 + bh)
    return im.crop(box).resize((w, h), Image.LANCZOS), box

hi, hb = cut(hx0, hy0, hx1, 1840, 900)
cr, cb = cut(cx0, cy0, cx1, 580, 330)
hi.save(f'{out}/highlight-{n}.png')
cr.save(f'{out}/crop-{n}.png')
print(f'highlight-{n}.png 1840x900 from {hb}; crop-{n}.png 580x330 from {cb}; source {W}x{H}')
