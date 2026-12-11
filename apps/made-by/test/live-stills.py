"""The pictures taken on a real site, cut to the app's own part, so no outside logo and no person's account name is
shown, and set under a caption. The full captures stay in docs/reviews/live. Run from the repo root."""
from PIL import Image, ImageDraw, ImageFont

LIVE = 'docs/reviews/live/'
font = ImageFont.truetype('C:/Windows/Fonts/seguisb.ttf', 38)


def page(words, back, ink, ground, parts, out):
    img = Image.new('RGB', (1920, 1080), ground)
    draw = ImageDraw.Draw(img)
    draw.rectangle((0, 0, 1920, 80), fill=back)
    draw.text(((1920 - draw.textlength(words, font=font)) / 2, 14), words, font=font, fill=ink)
    sizes = [(round((b[2] - b[0]) * s), round((b[3] - b[1]) * s)) for _, b, s in parts]
    y = 80 + (1000 - sum(h for _, h in sizes) - 24 * (len(parts) - 1)) // 2
    for (name, box, _), (w, h) in zip(parts, sizes):
        assert w <= 1900 and y + h <= 1080, (out, w, y + h)
        img.paste(Image.open(LIVE + name).convert('RGB').crop(box).resize((w, h), Image.LANCZOS), ((1920 - w) // 2, y))
        y += h + 24
    img.save(LIVE + 'composed/' + out)


# the chat's answer, then the suggestion waiting in the app
page('On a real site: the agent proposes in chat, and a person decides.', '#d6a847', '#1a1405', '#ffffff',
     [('agent-proposal-chat.png', (1030, 288, 1378, 478), 2.9), ('agent-proposal-waits.png', (74, 74, 960, 227), 1.9)],
     'agent-proposes-live.png')
# closing refused for a real work item, then closed; the line with the account's name is left out
page('On a real site: closing waits for the work item, then locks the loan.', '#b08d57', '#12231b', '#1f3a2e',
     [('closing-waits-live.png', (0, 56, 1030, 222), 1.7), ('closing-done-live.png', (0, 60, 1030, 335), 1.7)],
     'closing-live.png')
print('live pictures composed')
# the real chat turns down a summary that says there is no new damage
page('On a real site: the agent may not save that there is no new damage.', '#b08d57', '#12231b', '#ffffff',
     [('loan-home-agent-refuses.png', (1450, 100, 1900, 625), 1.8)], 'agent-refuses-live.png')
# the real chat writes the deviation note, and the record shows it with what was checked
page('On a real site: the agent writes the note, and code checks every number.', '#1b4f8f', '#ffffff', '#ffffff',
     [('cv-note-chat.png', (1032, 258, 1380, 498), 1.9), ('cv-note-panel.png', (390, 315, 1280, 514), 1.9)],
     'cv-note-live.png')
