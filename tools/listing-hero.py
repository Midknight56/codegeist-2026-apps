"""Make the Marketplace hero picture (960x600) from each app's banner.png: scale to 960 wide, pad with the banner's corner colour."""
import sys
from PIL import Image
apps = sys.argv[1:]
for a in apps:
    d = f'docs/submission/{a}/listing'
    b = Image.open(f'{d}/banner.png').convert('RGB')
    w = 960; h = round(b.height * w / b.width)
    b2 = b.resize((w, h), Image.LANCZOS)
    hero = Image.new('RGB', (960, 600), b.getpixel((2, 2)))
    hero.paste(b2, (0, (600 - h) // 2))
    hero.save(f'{d}/hero.png'); print(a, hero.size)
