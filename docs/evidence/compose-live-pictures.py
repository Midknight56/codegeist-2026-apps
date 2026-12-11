# Puts the pictures taken in a real Rovo chat (9 December 2026) onto the 1920 by 1080 pictures of the stills row.
# Run from the repo root: python docs/evidence/compose-live-pictures.py
from PIL import Image, ImageDraw, ImageFont
F = 'C:/Windows/Fonts/segoeuib.ttf'
font = ImageFont.truetype(F, 34)

def card(ground, ink, parts, labels, out):
    c = Image.new('RGB', (1920, 1080), ground)
    d = ImageDraw.Draw(c)
    for (path, box), label in zip(parts, labels):
        im = Image.open(path).convert('RGB')
        x, y, w, h = box
        s = min(w / im.width, h / im.height)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        d.text((x, y - 56), label, font=font, fill=ink)
        c.paste(im, (x, y))
    c.save(out)
    print(out)

C = 'docs/reviews/live/composed/'
card((10, 10, 12), (230, 190, 100),
     [('docs/submission/made-by/stills/agent-proposal-chat.png', (80, 120, 600, 920)), ('docs/submission/made-by/stills/agent-proposal-waits.png', (760, 300, 1100, 500))],
     ['Asked in the Rovo chat', 'On the Assets screen, waiting for a person'], C + 'agent-proposes-live.png')
card((243, 248, 251), (18, 77, 150),
     [('docs/submission/cold-verdict/stills/agent-note-chat.png', (80, 120, 600, 900)), ('docs/submission/cold-verdict/stills/agent-note-record.png', (720, 200, 1140, 700))],
     ['The agent saves the note', 'The note on record NWD-103: Rule 6a'], C + 'cv-note-live.png')
card((31, 58, 46), (240, 217, 171),
     [('docs/submission/loan-home/stills/agent-refuses-live.png', (500, 120, 700, 940))],
     ['The agent is asked to save "no new damage"'], C + 'agent-refuses-live.png')
