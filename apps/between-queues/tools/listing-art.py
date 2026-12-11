"""Draw the Between Queues logo (144x144) and banner (1120x548) from the app's own palette and fonts.

The mark: two queues side by side, blue and rust, as in the app's lanes, with a dashed red ring between them for the
ticket that reaches neither. Drawn at 4x and scaled down, so the edges stay smooth.

  python tools/listing-art.py <out_dir>
"""
import sys
from PIL import Image, ImageDraw, ImageFont

PAPER, CARD, INK, MUTED = '#f4e6dc', '#fffaf6', '#2a1d18', '#5e4a40'
ONE, TWO, BAD = '#1d4f91', '#a8410a', '#a61b1b'
FONTS = r'C:\Windows\Fonts'


def heading(size):
    f = ImageFont.truetype(rf'{FONTS}\bahnschrift.ttf', size)
    try:
        f.set_variation_by_name('Bold Condensed')
    except Exception:
        pass
    return f


def mark(d, x, y, s):
    """The mark in a box s wide at (x, y)."""
    lane_w, gap = s * 0.30, s * 0.40
    r = s * 0.07
    d.rounded_rectangle((x, y, x + lane_w, y + s), r, fill=ONE)
    d.rounded_rectangle((x + s - lane_w, y, x + s, y + s), r, fill=TWO)
    cx, cy, rad = x + s / 2, y + s * 0.62, gap * 0.40
    w = max(2, round(s * 0.07))
    # dashed ring: 8 arcs with gaps, thick enough to read at 32 px
    for i in range(8):
        a0 = i * 45 + 8
        d.arc((cx - rad, cy - rad, cx + rad, cy + rad), a0, a0 + 29, fill=BAD, width=w)
    # two tickets inside each lane
    for lx, col in ((x, ONE), (x + s - lane_w, TWO)):
        for k in range(2):
            ty = y + s * (0.18 + k * 0.22)
            d.rounded_rectangle((lx + lane_w * 0.18, ty, lx + lane_w * 0.82, ty + s * 0.12), s * 0.03, fill=CARD)


def logo(out):
    S = 576
    im = Image.new('RGB', (S, S), PAPER)
    d = ImageDraw.Draw(im)
    mark(d, S * 0.14, S * 0.16, S * 0.72)
    im.resize((144, 144), Image.LANCZOS).save(f'{out}/logo.png')
    if len(sys.argv) > 2:
        im.resize((32, 32), Image.LANCZOS).save(sys.argv[2])


def banner(out):
    k = 2
    W, H = 1120 * k, 548 * k
    im = Image.new('RGB', (W, H), PAPER)
    d = ImageDraw.Draw(im)
    d.text((72 * k, 170 * k), 'Between Queues', font=heading(92 * k), fill=INK)
    body = ImageFont.truetype(rf'{FONTS}\segoeui.ttf', 30 * k)
    d.text((74 * k, 300 * k), 'Find the tickets that reach neither', font=body, fill=MUTED)
    d.text((74 * k, 342 * k), 'of your two queues, or both.', font=body, fill=MUTED)
    mark(d, 760 * k, 134 * k, 280 * k)
    im.resize((1120, 548), Image.LANCZOS).save(f'{out}/banner.png')


if __name__ == '__main__':
    o = sys.argv[1]
    logo(o)
    banner(o)
    for f in ('logo.png', 'banner.png'):
        print(f, Image.open(f'{o}/{f}').size)
