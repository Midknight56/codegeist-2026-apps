# Sets the picture of an origin mark read from a file (stills 14) above the refusal of "no AI" text (stills 17) on one picture.
# Run from the repo root after node apps/made-by/test/stills.mjs made-by. The code is the one run to make stills/headline-mark-and-refusal.png.
from PIL import Image, ImageDraw, ImageFont
S = 'docs/submission/made-by/stills/'
a = Image.open(S + '14-a-mark-read-from-a-picture.png').convert('RGB').crop((127, 100, 1793, 545))
b = Image.open(S + '17-a-text-turned-down.png').convert('RGB').crop((127, 100, 1793, 515))
c = Image.new('RGB', (1920, 1080), (10, 10, 12)); d = ImageDraw.Draw(c)
f = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 34)
d.text((127, 40), 'A mark read from a file', font=f, fill=(230, 190, 100)); c.paste(a, (127, 90))
d.text((127, 560), 'And the "no AI" text that the record refuses', font=f, fill=(230, 190, 100)); c.paste(b, (127, 610))
c.save(S + 'headline-mark-and-refusal.png')
