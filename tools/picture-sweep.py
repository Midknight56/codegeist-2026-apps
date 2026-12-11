"""Reads every PNG and JPEG under a folder with Windows' own text reader (apps/between-queues/tools/ocr.ps1) and lists
the pictures that show a person's name, an "AF" avatar, an email address or a site address. It changes no picture.

Each picture is read four ways, as in apps/between-queues/tools/picture-name-check.py: as it is at 2x, grey at 2x,
inverted at 2x (white text on a coloured badge) and black and white at 3x.

    python -I tools/picture-sweep.py <folder> --out <report.tsv> [--names "First Last"]

--names: words to look for, besides the built in ones; give them on the command line so this file names nobody.
Writes one row per hit (picture, kind, the words read) and prints the counts.
"""
import argparse
import os
import re
import subprocess
import sys
import tempfile

from PIL import Image, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
OCR = os.path.join(HERE, '..', 'apps', 'between-queues', 'tools', 'ocr.ps1')
BATCH = 20  # pictures per call of the text reader


def variants(path, out, k):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    s2 = min(2, 9000 / max(w, h)); s3 = min(3, 9000 / max(w, h))  # the reader refuses a side over 10,000 pixels
    big = im.resize((max(1, int(w * s2)), max(1, int(h * s2))), Image.LANCZOS)
    grey = ImageOps.grayscale(big)
    bw = ImageOps.grayscale(im.resize((max(1, int(w * s3)), max(1, int(h * s3))), Image.LANCZOS)).point(lambda p: 255 if p > 150 else 0)
    files = []
    for tag, v in (('plain', big), ('grey', grey), ('inverted', ImageOps.invert(grey)), ('bw', bw)):
        f = os.path.join(out, f'p{k}-{tag}.png')
        v.save(f)
        files.append(f)
    return files


def rules(names):
    words = [w for n in names for w in n.split() if len(w) > 2]
    out = []
    if words:
        out.append(('name', re.compile(r'\b(' + '|'.join(map(re.escape, words)) + r')\b', re.I)))
    out += [
        ('AF avatar', re.compile(r'(?<![A-Za-z])AF(?![A-Za-z])')),
        ('email', re.compile(r'[\w.+-]+@[\w-]+\.[A-Za-z][\w.-]*')),
        ('site address', re.compile(r'[\w-]+\.atlassian\.net|midknight', re.I)),
    ]
    return out


def main():
    p = argparse.ArgumentParser()
    p.add_argument('folder')
    p.add_argument('--out', required=True)
    p.add_argument('--names', action='append', default=[])
    a = p.parse_args()
    pics = sorted(os.path.join(d, f) for d, ds, fs in os.walk(a.folder) if '.git' not in d and 'node_modules' not in d
                  for f in fs if f.lower().endswith(('.png', '.jpg', '.jpeg')))
    checks = rules(a.names)
    hits, failed = [], []
    with tempfile.TemporaryDirectory() as tmp:
        for start in range(0, len(pics), BATCH):
            chunk = pics[start:start + BATCH]
            files, owner = [], {}
            for k, pic in enumerate(chunk, start):
                try:
                    for f in variants(pic, tmp, k):
                        files.append(f)
                        owner[os.path.basename(f)] = pic
                except Exception as e:  # a picture the reader cannot open is listed, never skipped quietly
                    failed.append((pic, str(e)))
            # with -File, PowerShell binds only the first of many paths to -Paths; a list file passes them all
            listing = os.path.join(tmp, 'paths.txt')
            with open(listing, 'w', encoding='utf-8') as f:
                f.write('\n'.join(files))
            cmd = f"& '{OCR}' -Paths (Get-Content -LiteralPath '{listing}' -Encoding UTF8)"
            r = subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', cmd],
                               capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=1800)
            text = {}
            for line in r.stdout.splitlines():
                name, _, said = line.partition('\t')
                if name in owner:
                    text.setdefault(owner[name], []).append(said)
            for pic in chunk:
                if pic not in text and pic not in [f[0] for f in failed]:
                    failed.append((pic, 'no text came back'))
                said = ' | '.join(text.get(pic, []))
                for kind, rx in checks:
                    found = sorted({m.group(0) for m in rx.finditer(said)})
                    if found:
                        hits.append((os.path.relpath(pic, a.folder).replace('\\', '/'), kind, ', '.join(found)))
            for f in files + [listing]:
                os.remove(f)
            print(f'{min(start + BATCH, len(pics))} of {len(pics)} read, {len(hits)} hits', flush=True)
    with open(a.out, 'w', encoding='utf-8', newline='\n') as f:
        f.write('picture\tkind\twords read\n')
        for h in hits:
            f.write('\t'.join(h) + '\n')
        for pic, why in failed:
            f.write(f'{os.path.relpath(pic, a.folder)}\tnot read\t{why}\n')
    kinds = {}
    for h in hits:
        kinds[h[1]] = kinds.get(h[1], 0) + 1
    print(f'{len(pics)} pictures, {len({h[0] for h in hits})} with a hit; ' + ', '.join(f'{k} {v}' for k, v in kinds.items()) + f'; not read {len(failed)}')


if __name__ == '__main__':
    main()
