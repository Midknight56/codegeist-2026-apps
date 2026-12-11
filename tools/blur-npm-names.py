"""Pixelates personal npm account names in pictures, where Before Install's "A different publisher" finding shows them.

    python -I tools/blur-npm-names.py --list <names.txt> --sheet <before-after.png> <picture> [...]   blur in place
    python -I tools/blur-npm-names.py --list <names.txt> --find <picture> [...]                       only say what it would blur

A word is blurred when (a) it is a name in the list, or (b) it stands in quotes after "published by" on the same line
and is not a bot or organisation account (BOTS below). The list is a local file (NPM_PEOPLE_FILE), never in the repository. Words are found with Windows' own text reader
(tools/ocr-words.ps1) on the picture at 2x, so their boxes are halved back. --list is one name per line (# starts a
note). The before and after sheet shows every blurred box, before on the left and after on the right.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OCR = os.path.join(HERE, 'ocr-words.ps1')
# accounts that are a bot or an organisation, not a person: not blurred
# accounts of the app's own made up starter data (packages/engines/before-install/src/fixtures/garden.ts): not real people
SAMPLE = ('mira-gardens', 'mira-gardner-2', 'sol-seeds')
BOTS = re.compile(r'^(github|actions|oss-bot|typescript-bot|npm-cli-ops|microsoft1es|react-bot|.*-bot|.*bot)$', re.I)
SCALE = 2
BLOCK = 7  # pixel size of the blur blocks


def clean(word):
    return re.sub(r'^[^A-Za-z0-9@]+|[^A-Za-z0-9]+$', '', word)


def read_words(pictures):
    """For each picture, its OCR lines with word boxes in the picture's own pixels."""
    out = {}
    with tempfile.TemporaryDirectory() as tmp:
        big, back = [], {}
        for k, p in enumerate(pictures):
            im = Image.open(p).convert('RGB')
            s = min(SCALE, 9000 / max(im.size))
            f = os.path.join(tmp, f'{k}.png')
            im.resize((int(im.width * s), int(im.height * s)), Image.LANCZOS).save(f)
            big.append(f)
            back[f] = (p, s)
        listing = os.path.join(tmp, 'list.txt')
        with open(listing, 'w', encoding='utf-8') as fh:
            fh.write('\n'.join(big))
        r = subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', OCR, '-List', listing],
                           capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=3600)
        for line in r.stdout.splitlines():
            if not line.startswith('{'):
                continue
            d = json.loads(line, strict=False)  # PowerShell 5.1 leaves some control characters unescaped
            p, s = back[d['file']]
            lines = d.get('lines') or []
            lines = [lines] if isinstance(lines, dict) else lines
            fixed = []
            for ln in lines:
                words = ln.get('words') or []
                words = [words] if isinstance(words, dict) else words
                fixed.append({'text': ln.get('text', ''), 'words': [dict(w, x=w['x'] / s, y=w['y'] / s, w=w['w'] / s, h=w['h'] / s) for w in words]})
            out[p] = fixed
    missing = [p for p in pictures if p not in out]
    if missing:
        sys.exit(f'the text reader gave nothing for {len(missing)} picture(s), first: {missing[0]}')
    return out


def targets(lines, names):
    """The words to blur on one picture: (word, box) pairs."""
    hits = []
    for ln in lines:
        words = ln['words']
        after = None  # index of the word after "published by"
        for i, w in enumerate(words):
            if i and words[i - 1]['t'].lower() == 'published' and w['t'].lower().startswith('by'):
                after = i + 1
        for i, w in enumerate(words):
            c = clean(w['t'])
            if not c:
                continue
            parts = [x for x in re.split(r'[^A-Za-z0-9._-]+', c.lower()) if x]  # a joined token such as "name+bot" holds a name
            listed = any(x in names and len(x) >= 4 for x in parts + [c.lower()]) \
                or any(n in c.lower() for n in names if len(n) >= 5)  # OCR may join a name to the next word  # a short handle (ai, dy, leo) is also a plain word: only in quotes
            quoted = after is not None and i >= after and ('"' in w['t'] or '“' in w['t'] or '”' in w['t']) and not BOTS.match(c) \
                and not any(x.startswith(c.lower()) for x in SAMPLE)
            if listed or quoted:
                hits.append((c, (w['x'], w['y'], w['w'], w['h'])))
    return hits


def pixelate(im, box, pad=3):
    x, y, w, h = box
    a, b = max(0, int(x - pad)), max(0, int(y - pad))
    c, d = min(im.width, int(x + w + pad + 1)), min(im.height, int(y + h + pad + 1))
    region = im.crop((a, b, c, d))
    small = region.resize((max(1, (c - a) // BLOCK), max(1, (d - b) // BLOCK)), Image.BILINEAR)
    im.paste(small.resize(region.size, Image.NEAREST), (a, b))
    return (a, b, c, d)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('pictures', nargs='+')
    p.add_argument('--list', default=os.environ.get('NPM_PEOPLE_FILE'), help='the local list of personal npm accounts (default NPM_PEOPLE_FILE; never in the repository)')
    p.add_argument('--sheet')
    p.add_argument('--find', action='store_true')
    a = p.parse_args()
    if not a.list or not os.path.isfile(a.list):
        sys.exit('give --list or set NPM_PEOPLE_FILE')
    names = {l.split('#')[0].strip().lower() for l in open(a.list, encoding='utf-8') if l.split('#')[0].strip()}
    words = read_words(a.pictures)
    pairs, total = [], 0
    for pic in a.pictures:
        hits = targets(words[pic], names)
        if not hits:
            continue
        total += len(hits)
        print(f'{pic}: {len(hits)} word(s): ' + ', '.join(c for c, _ in hits))
        if a.find:
            continue
        im = Image.open(pic)
        mode = im.mode
        im = im.convert('RGB')
        before = im.copy()
        for _, box in hits:
            area = pixelate(im, box)
            m = 24
            cut = (max(0, area[0] - m * 4), max(0, area[1] - m), min(im.width, area[2] + m * 4), min(im.height, area[3] + m))
            pairs.append((os.path.basename(pic), before.crop(cut), im.crop(cut)))
        (im.convert(mode) if mode in ('RGBA', 'P', 'L') and mode != 'P' else im).save(pic)
    print(f'{total} word(s) on {len({x[0] for x in pairs}) if pairs else 0} picture(s)')
    if a.sheet and pairs:
        w = max(b.width for _, b, _ in pairs) * 2 + 30
        h = sum(b.height + 22 for _, b, _ in pairs) + 10
        sheet = Image.new('RGB', (w, h), (34, 34, 34))
        d = ImageDraw.Draw(sheet)
        y = 6
        for name, b, af in pairs:
            d.text((8, y), f'{name}: before | after', fill=(230, 230, 230))
            sheet.paste(b, (8, y + 16))
            sheet.paste(af, (8 + b.width + 14, y + 16))
            y += b.height + 22
        sheet.save(a.sheet)
        print('sheet:', a.sheet)


if __name__ == '__main__':
    main()
