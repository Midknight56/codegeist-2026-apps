# One picture from two taken on a real site on 9 December 2026: the lot of three shipments, held and rejected, and the
# decision a person recorded (their name blurred in both). Run from the repo root: python docs/evidence/cold-verdict/compose-lot-live.py
from PIL import Image

S = 'docs/submission/cold-verdict/stills/'
lot = Image.open(S + 'lot-of-three-live.png').convert('RGB')
decided = Image.open(S + 'hold-decided-live.png').convert('RGB')
# from the rejection line down: the list of lots above it is left out
top = lot.crop((0, 402, lot.width, lot.height))
width = 1200
fit = lambda im: im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
top, decided = fit(top), fit(decided)
page = Image.new('RGB', (width + 40, top.height + decided.height + 60), (243, 248, 251))
page.paste(top, (20, 20))
page.paste(decided, (20, top.height + 40))
page.save(S + 'lot-held-on-a-real-site.png')
print(page.size)
