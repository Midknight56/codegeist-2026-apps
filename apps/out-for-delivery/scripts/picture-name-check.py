"""Rule 38 for pictures: no picture a judge sees names the owner.

Each picture is read with Windows' own text reader (scripts/ocr.ps1) four ways: as it is at 2x, in grey at 2x,
inverted at 2x (white text on a coloured badge, such as a Jira @mention, reads as dark text), and as black and white
at 3x. The owner's two name words are kept as short hashes, so this file does not name him.

    python apps/out-for-delivery/scripts/picture-name-check.py <picture or folder> [...]

Prints one line per picture that holds a name word, and exits 1 if any does.
"""
import hashlib, os, re, subprocess, sys, tempfile
from PIL import Image, ImageOps

BANNED = {'c23ad6f184120146', '78d3c5c059cb1b18'}
HERE = os.path.dirname(os.path.abspath(__file__))

def pictures(args):
    for a in args:
        if os.path.isdir(a):
            for root, _, names in os.walk(a):
                for n in sorted(names):
                    if n.lower().endswith(('.png', '.jpg', '.jpeg')) and n != 'contact-sheet.png':
                        yield os.path.join(root, n)
        else:
            yield a

def variants(path, out):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    # Windows OCR refuses pictures over 10,000 pixels on a side
    s2 = min(2, 9000 / max(w, h)); s3 = min(3, 9000 / max(w, h))
    big = im.resize((int(w * s2), int(h * s2)), Image.LANCZOS)
    grey = ImageOps.grayscale(big)
    files = []
    for tag, v in [('plain', big), ('grey', grey), ('inverted', ImageOps.invert(grey)),
                   ('bw', ImageOps.grayscale(im.resize((int(w * s3), int(h * s3)), Image.LANCZOS)).point(lambda p: 255 if p > 150 else 0))]:
        f = os.path.join(out, f'{len(os.listdir(out))}-{tag}.png'); v.save(f); files.append(f)
    return files

def named(text):
    return sorted({w for w in re.findall(r'[A-Za-z]+', text) if hashlib.sha256(w.lower().encode()).hexdigest()[:16] in BANNED})

def load_hashes(path):
    """The salt and {hash: length} of a hashes file (made by tools/npm-people-hashes.py)."""
    salt, table = None, {}
    with open(path, encoding='utf-8') as f:
        for line in f:
            line = line.split('#')[0].strip()
            if line.startswith('salt '):
                salt = line.split()[1]
            elif line:
                h, n = line.split()
                table[h] = int(n)
    return salt, table

def listed(text, hashes):
    """How many listed accounts can be read in the text. The words are hashed with the file's salt and compared, so
    the names are never in the repository. A name of 4 letters or more counts as a word; one of 5 or more also inside
    a longer word (the reader may join a name to the next word); a shorter one (an npm handle such as "ai" is also a
    plain word) only in quotes after "published by"."""
    salt, table = hashes
    h = lambda w: hashlib.sha256((salt + w).encode()).hexdigest()[:16]
    seen = {re.sub(r'[._-]+$', '', t).lower() for t in re.findall(r'[A-Za-z0-9][A-Za-z0-9._-]*', text)}
    quoted = {m.lower() for m in re.findall(r'published by\s*["\u201c\u201d]+\s*([A-Za-z0-9._-]+)', text, re.I)}
    found = {h(w) for w in seen if len(w) >= 4 and h(w) in table} | {h(w) for w in quoted if h(w) in table}
    lengths = {n for n in table.values() if n >= 5}
    for w in seen:
        for n in lengths:
            for i in range(len(w) - n + 1):
                x = h(w[i:i + n])
                if table.get(x) == n:
                    found.add(x)
    return len(found)

def ocr(files):
    """The text the reader gives for each file: one (file name, text) pair per file it answered for."""
    # with -File, PowerShell binds only the first of many paths to -Paths; a list file passes every one
    with tempfile.TemporaryDirectory() as d:
        listing = os.path.join(d, 'paths.txt')
        with open(listing, 'w', encoding='utf-8') as f:
            f.write('\n'.join(os.path.abspath(x) for x in files))
        cmd = f"& '{os.path.join(HERE, 'ocr.ps1')}' -Paths (Get-Content -LiteralPath '{listing}' -Encoding UTF8)"
        r = subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', cmd],
                           capture_output=True, text=True, encoding='utf-8', errors='replace')
    return [tuple(l.split('\t', 1)) if '\t' in l else (l, '') for l in r.stdout.splitlines() if l.strip()]

def main(args):
    if args[:1] == ['--lines']:  # print the name of each file the reader answered for
        for name, _ in ocr(args[1:]):
            print(name)
        return 0
    hashes = None
    if args[:1] == ['--hashes']:  # also fail on any account of this hashes file that can be read
        hashes = load_hashes(args[1])
        args = args[2:]
    found = 0
    with tempfile.TemporaryDirectory() as out:
        for p in pictures(args):
            files = variants(p, out)
            text = ' '.join(t for _, t in ocr(files))
            hits = named(text)
            if hits:
                found += 1
                print(f'NAMED {p}: {len(hits)} name word(s)')
            seen = listed(text, hashes) if hashes else 0
            if seen:
                found += 1
                print(f'LISTED {p}: {seen} listed name(s)')
    print(f'checked, {found} picture(s) name the owner' + (' or show a listed name' if hashes else ''))
    return 1 if found else 0

if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
