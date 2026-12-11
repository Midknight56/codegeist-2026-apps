# The live Rovo picture without Rovo's own used "Please review" card: its greyed "Confirm selected" read as a step still to take.
# The original stays at docs/reviews/live/composed/agent-proposes-live.png. Run: python docs/evidence/made-by/compose-agent-still.py
from PIL import Image, ImageDraw
D = 'docs/reviews/live/composed/'
im = Image.open(D + 'agent-proposes-live.png').convert('RGB')
reply = im.crop((80, 760, 641, 1040))
d = ImageDraw.Draw(im)
d.rectangle((80, 185, 641, 1040), fill=(10, 10, 12))
im.paste(reply, (80, 185))
im.save(D + 'agent-proposes-live-cut.png')
print(im.size)
