# The build step as it answered on a Jira site: every answer line is read from docs/submission/made-by/LIVE-RUN.txt, so the picture cannot
# say something the record of the run does not. Run from the repo root: python docs/evidence/made-by/compose-build-step-live.py
import re
from PIL import Image, ImageDraw, ImageFont
run = open('docs/submission/made-by/LIVE-RUN.txt', encoding='utf-8').read().replace('\r\n', '\n')
one = run[run.index('1. The build step'):run.index('2. The same, no key')]
two = run[run.index('2. The same, no key'):run.index('3. The same, a wrong key')]
code1, body1 = re.search(r'HTTP (\d+)', one).group(1), re.search(r'STOP\. .*', one).group(0).strip()
code2, body2 = re.search(r'HTTP (\d+)', two).group(1), re.search(r'Refused\.', two).group(0)
assert (code1, code2) == ('409', '401')
W, H = 1920, 1080
im = Image.new('RGB', (W, H), (14, 13, 18))
d = ImageDraw.Draw(im)
d.rectangle([0, 0, W, 80], fill=(215, 168, 70))
head = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 36)
mono = ImageFont.truetype('C:/Windows/Fonts/consola.ttf', 34)
bold = ImageFont.truetype('C:/Windows/Fonts/consolab.ttf', 34)
title = 'A build step asks the gate. STOP answers %s, so the step fails.' % code1
d.text(((W - d.textlength(title, font=head)) / 2, 18), title, font=head, fill=(20, 18, 22))
d.rounded_rectangle([68, 170, 1852, 900], radius=14, fill=(23, 21, 28), outline=(60, 56, 70), width=2)
white, red = (232, 228, 218), (255, 128, 112)
lines = [
    ('# 9 December 2026, a live site. build.json: the game, build 0.41 and its 208 file names', white, mono),
    ('$ curl -X POST "$MADE_BY_URL" \\', white, mono),
    ('    -H "Authorization: Bearer $MADE_BY_KEY" --data-binary @build.json', white, mono),
    ('HTTP ' + code1, red, bold),
    (body1, red, bold),
    ('', white, mono),
    ('# the same call with no key', white, mono),
    ('HTTP ' + code2, white, bold),
    (body2, white, bold),
]
y = 220
for text, colour, font in lines:
    d.text((126, y), text, font=font, fill=colour)
    y += 70
im.save('docs/reviews/live/composed/build-step-stops-live.png')
print('saved')
