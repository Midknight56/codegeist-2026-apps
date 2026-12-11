# The live refusal on one picture: the chat on the left (the question, the save the assistant asked a person to confirm, its answer), the
# app's own list of turned down texts on the right. Both are captures of 9 December 2026 (docs/reviews/live/made-by-*-raw.png). The used
# buttons of the confirm card are cut out, so no greyed control reads as a step still to take. Nothing else is painted.
# Run from the repo root: python docs/evidence/made-by/compose-agent-refusal.py
from PIL import Image, ImageDraw, ImageFont
R = 'docs/reviews/live/'
chat = Image.open(R + 'made-by-agent-refuses-raw.png').convert('RGB')
app = Image.open(R + 'made-by-turned-down-list-raw.png').convert('RGB')
W, H = 1500, 940
out = Image.new('RGB', (W, H), (10, 10, 12))
d = ImageDraw.Draw(out)
font = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 28)
GOLD = (215, 168, 70)

# the chat: question and card (without its used buttons), then the answer; the scroll bar is left out
left = Image.new('RGB', (515, 420 + 12 + 250), (255, 255, 255))
left.paste(chat.crop((0, 75, 515, 495)), (0, 0))
ImageDraw.Draw(left).line([(30, 419), (487, 419)], fill=(223, 225, 230), width=2)
left.paste(chat.crop((0, 660, 515, 910)), (0, 432))
lw = 530
left = left.resize((lw, round(left.height * lw / left.width)), Image.LANCZOS)
top = (H - left.height) // 2 + 20
d.text((30, top - 52), 'Asked in the chat', font=font, fill=GOLD)
out.paste(left, (30, top))

rw = 900
right = app.resize((rw, round(app.height * rw / app.width)), Image.LANCZOS)
rtop = (H - right.height) // 2 + 20
d.text((580, rtop - 52), 'In the app: refused, and kept for a person', font=font, fill=GOLD)
out.paste(right, (580, rtop))
print('left bottom', top + left.height, 'right bottom', rtop + right.height, 'of', H)
assert top - 52 >= 0 and top + left.height <= H
out.save('docs/submission/made-by/stills/agent-refuses-live.png')
