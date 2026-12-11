"""Make a Marketplace highlight from the newest single capture (already near the 1840:900 shape).
Usage: python tools/listing-one.py <app> <n> <cx> <cy>   (crop 580x330 cut at (cx, cy) of the 1840x900 picture)"""
import glob, os, sys
from PIL import Image
app, n, cx, cy = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
d = os.environ.get('SCREENSHOT_DIR') or sys.exit('Set SCREENSHOT_DIR to the folder the browser screenshots are saved in')
src = sorted(glob.glob(os.path.join(d, '*.png')), key=os.path.getmtime)[-1]
im = Image.open(src).convert('RGB'); w, h = im.size
th = round(w * 900 / 1840)
im = im.crop((0, 0, w, min(h, th))) if h >= th else im
im = im.resize((1840, 900), Image.LANCZOS)
out = f'docs/submission/{app}/listing'
im.save(f'{out}/highlight-{n}.png'); im.crop((cx, cy, cx + 580, cy + 330)).save(f'{out}/crop-{n}.png')
print('source', (w, h)); [print(f, Image.open(f).size) for f in (f'{out}/highlight-{n}.png', f'{out}/crop-{n}.png')]
