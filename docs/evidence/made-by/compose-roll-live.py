# The roll read from a project on a live site (9 December 2026): the roll with the one person missing, and the answer to "Read the work".
# The empty form between them (greyed buttons) is cut out; the one name was pixelated at capture. Original: docs/reviews/live/made-by-roll-from-mys-raw.png.
# Run from the repo root: python docs/evidence/made-by/compose-roll-live.py
from PIL import Image
im = Image.open('docs/reviews/live/made-by-roll-from-mys-raw.png').convert('RGB')
bg = im.getpixel((4, 100))
top, line = im.crop((0, 0, 1235, 445)), im.crop((0, 908, 1235, 950))
out = Image.new('RGB', (1295, 445 + 42 + 70), bg)
out.paste(top, (30, 24))
out.paste(line, (30, 24 + 445 + 8))
out.save('docs/submission/made-by/stills/roll-from-a-jira-project-live.png')
print(out.size)
