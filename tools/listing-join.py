"""Join two side by side real-pixel captures into one 1840x900 Marketplace highlight, and fit a crop to 580x330.
Usage: python tools/listing-join.py <left.png> <right.png> <crop.png> <listing_dir> <n>"""
import sys
from PIL import Image
left, right, crop, out, n = sys.argv[1:6]
a, b = Image.open(left).convert('RGB'), Image.open(right).convert('RGB')
h = min(a.height, b.height)
joined = Image.new('RGB', (a.width + b.width, h))
joined.paste(a.crop((0, 0, a.width, h)), (0, 0)); joined.paste(b.crop((0, 0, b.width, h)), (a.width, 0))
print('joined', joined.size)
if joined.size != (1840, 900): joined = joined.resize((1840, 900), Image.LANCZOS)
joined.save(f'{out}/highlight-{n}.png')
c = Image.open(crop).convert('RGB')
print('crop source', c.size)
if c.size != (580, 330): c = c.resize((580, 330), Image.LANCZOS)
c.save(f'{out}/crop-{n}.png')
for f in (f'{out}/highlight-{n}.png', f'{out}/crop-{n}.png'): print(f, Image.open(f).size)
