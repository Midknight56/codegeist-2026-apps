"""Make one Marketplace highlight from the two newest side by side captures in SCREENSHOT_DIR.
Usage: python tools/listing-shot.py <app> <n> <cx> <cy>
Joins the two newest PNGs (left, right) into highlight-<n>.png (1840x900) and cuts crop-<n>.png (580x330) at (cx, cy)
of the joined picture. Prints both sizes read back."""
import glob, os, sys
from PIL import Image
app, n, cx, cy = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
d = os.environ.get('SCREENSHOT_DIR') or sys.exit('Set SCREENSHOT_DIR to the folder the browser screenshots are saved in')
left, right = sorted(glob.glob(os.path.join(d, '*.png')), key=os.path.getmtime)[-2:]
a, b = Image.open(left).convert('RGB'), Image.open(right).convert('RGB')
h = min(a.height, b.height)
j = Image.new('RGB', (a.width + b.width, h)); j.paste(a.crop((0, 0, a.width, h)), (0, 0)); j.paste(b.crop((0, 0, b.width, h)), (a.width, 0))
if j.size != (1840, 900): j = j.resize((1840, 900), Image.LANCZOS)
out = f'docs/submission/{app}/listing'
j.save(f'{out}/highlight-{n}.png'); j.crop((cx, cy, cx + 580, cy + 330)).save(f'{out}/crop-{n}.png')
for f in (f'{out}/highlight-{n}.png', f'{out}/crop-{n}.png'): print(f, Image.open(f).size)
