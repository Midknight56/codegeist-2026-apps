# Puts the two live pictures of the closing gate (refused, then closed and locked), cropped so no account name shows,
# on one 1920 by 1080 picture for the stills row. Run from the repo root: python docs/evidence/loan-home/compose-closing-live.py
from PIL import Image
S = 'docs/submission/loan-home/stills/'
canvas = Image.new('RGB', (1920, 1080), (31, 58, 46))
a = Image.open(S + 'closing-waits-live.png').convert('RGB')
b = Image.open(S + 'closing-done-live.png').convert('RGB')
a = a.resize((1594, round(a.height * 1594 / a.width)), Image.LANCZOS)
b = b.resize((1594, round(b.height * 1594 / b.width)), Image.LANCZOS)
canvas.paste(a, (163, 150))
canvas.paste(b, (163, 150 + a.height + 50))
canvas.save('docs/reviews/live/composed/closing-live.png')
print(a.size, b.size)
