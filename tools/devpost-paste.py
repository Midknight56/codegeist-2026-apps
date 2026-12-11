"""Make a copy of each write up that is safe to paste into Devpost: docs/submission/<app>/devpost-paste.md.

Devpost shows a relative link or picture as a dead one. Run on submission day, after the last text change, and paste
from devpost-paste.md:

    python tools/devpost-paste.py --public-repo https://github.com/OWNER/REPO [--branch main]
        THE SUBMISSION DAY COMMAND: every file name becomes a link to that file. A picture that is in the gallery
        becomes "In the gallery, picture N: caption", others are dropped
    python tools/devpost-paste.py
        no repository: pictures as above, file names as plain words
    python tools/devpost-paste.py --public-repo URL --inline-pictures
        pictures from the repository inside the text. Not the default: that Devpost shows them was never proved
    python tools/devpost-paste.py --check      says which copies do not match their write up; changes nothing

Always: the title line goes (Devpost shows the title itself), and a gallery number in the text becomes the position a
judge sees, in the upload order of gallery/CAPTIONS.md. The write ups themselves are not changed.
"""
import argparse
import filecmp
import io
import os
import posixpath
import re
import sys

OUTSIDE = re.compile(r'^(https?:|mailto:)', re.I)
# a target may hold one level of brackets, as many web addresses do
TARGET = r'\(\s*<?((?:[^()\s>]|\([^()\s]*\))+)>?(?:\s+"[^"]*")?\s*\)'
TEXT = r'\[((?:[^\[\]]|\[[^\[\]]*\])*)\]'
IMAGE = re.compile('!' + TEXT + TARGET)
LINK = re.compile(r'(?<!!)' + TEXT + TARGET)
DEFINITION = re.compile(r'^\[([^\]]+)\]:[ \t]*(\S+)[^\n]*\n?', re.M)
HTML_IMAGE = re.compile(r'<img\b[^>]*?\bsrc\s*=\s*["\']([^"\']+)["\'][^>]*>', re.I)
HTML_LINK = re.compile(r'<a\b[^>]*?\bhref\s*=\s*["\']([^"\']+)["\'][^>]*>(.*?)</a>', re.I | re.S)
CODE = re.compile(r'(```[\s\S]*?```|`[^`\n]*`)')
KEEP = '\x00%d\x00'
DROP = '\x01'     # a picture that is not shown
SHOWN = '\x02'    # the start of an "In the gallery" line
EXT = r'(?:md|txt|json|csv|yml|mjs|ts|tsx|js)'
NAME = r'(?:[A-Za-z0-9_.-]+/)*[A-Za-z0-9_.-]+\.' + EXT
# names of other people's files that a write up talks about: never ours to link
NOT_OURS = {'package.json', 'package-lock.json', 'pnpm-lock.yaml', 'go.mod', 'pyproject.toml', 'pom.xml', 'meta.json', 'runtime.txt'}
SKIP_DIRS = {'node_modules', 'build', 'build-mock', 'dist', '.git'}


def gallery_order(root, app):
    """The gallery files in the order they are uploaded: as gallery/CAPTIONS.md names them."""
    folder = os.path.join(root, 'docs', 'submission', app, 'gallery')
    if not os.path.isdir(folder):
        return [], []
    files = sorted(f for f in os.listdir(folder) if f.endswith('.png') and 'contact' not in f)
    captions = os.path.join(folder, 'CAPTIONS.md')
    named = []
    if os.path.isfile(captions):
        with io.open(captions, encoding='utf-8') as f:
            for name in re.findall(r'(\d\d[a-z]?-[A-Za-z0-9._-]+?\.png)', f.read()):
                if name in files and name not in named:
                    named.append(name)
    unnamed = [f for f in files if f not in named]
    return named + unnamed, unnamed


class Copy:
    def __init__(self, root, app, repo, branch, inline):
        self.root, self.app, self.branch = root, app, branch
        self.repo = repo.rstrip('/') if repo else None
        self.inline = bool(self.repo) and inline
        self.order, unnamed = gallery_order(root, app)
        self.missing = []
        self.notes = [f'gallery file not named in CAPTIONS.md, counted last: {f}' for f in unnamed]
        self._index = None

    # ---- files ----
    def there(self, full):
        return os.path.isfile(os.path.join(self.root, full))

    def path(self, target):
        """The path of a relative target inside the repository."""
        bare = target.split('#')[0].split('?')[0]
        full = posixpath.normpath(posixpath.join('docs/submission', self.app, bare))
        if not os.path.exists(os.path.join(self.root, full)):
            self.missing.append(target)
        return full

    def folders(self):
        return [f'docs/submission/{self.app}', f'apps/{self.app}', f'packages/engines/{self.app}', f'docs/evidence/{self.app}']

    def index(self):
        if self._index is None:
            self._index = []
            for top in self.folders():
                for here, dirs, files in os.walk(os.path.join(self.root, top)):
                    dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
                    rel = os.path.relpath(here, self.root).replace(os.sep, '/')
                    self._index += [f'{rel}/{f}' for f in files]
        return self._index

    def find(self, name, ticked):
        """The one file a name in the text means, or None."""
        if posixpath.basename(name) in NOT_OURS:
            return None
        sub, app = f'docs/submission/{self.app}', f'apps/{self.app}'
        for full in [f'{sub}/{name}', f'{app}/{name}'] + ([name] if '/' in name else []):
            if self.there(full):
                return full
        if not (ticked or '/' in name):
            return None
        hits = [p for p in self.index() if p.endswith('/' + name)]
        return hits[0] if len(hits) == 1 else None

    def position(self, full):
        """Where this picture stands in the gallery, from 1, or None."""
        folder = f'docs/submission/{self.app}/gallery/'
        for i, name in enumerate(self.order):
            if full == folder + name:
                return i + 1
        if self.there(full):
            for i, name in enumerate(self.order):
                if filecmp.cmp(os.path.join(self.root, full), os.path.join(self.root, folder + name), shallow=False):
                    return i + 1
        return None

    def url(self, full, picture=False):
        if picture:
            return self.repo.replace('https://github.com/', 'https://raw.githubusercontent.com/') + f'/{self.branch}/{full}'
        return f'{self.repo}/blob/{self.branch}/{full}'

    def named(self, full):
        own = f'docs/submission/{self.app}/'
        return f'{full[len(own):]} in the submission folder' if full.startswith(own) else f'{full} in the code repository'

    # ---- pictures and links ----
    def picture(self, alt, target):
        if OUTSIDE.match(target):
            return None
        full = self.path(target)
        if self.inline:
            return f'![{alt}]({self.url(full, True)})'
        n = self.position(full)
        if n is None:
            return DROP
        words = alt.replace('|', ' ').strip()
        return f'{SHOWN}In the gallery, picture {n}' + (f': {words}' if words else '')

    def link(self, text, target):
        if OUTSIDE.match(target):
            return None
        if target.startswith('#'):  # a place on the same page: Devpost has no such places
            return text
        if text.startswith((DROP, SHOWN)):  # a picture that was itself a link
            return text
        full = self.path(target)
        if self.repo:
            return f'[{text}]({self.url(full)})'
        said = text.strip('`* ')
        if said and (full.endswith('/' + said) or full == said):
            return self.named(full)
        return f'{text} ({self.named(full)})'

    # ---- gallery numbers ----
    def numbers(self, md):
        by_number = {}
        for i, name in enumerate(self.order):
            by_number[name.split('-')[0]] = i + 1

        def stem(m):
            hit = [i + 1 for i, n in enumerate(self.order) if n[:-4] == m.group(2)]
            return f'{m.group(1)}allery picture {hit[0]}' if hit else m.group(0)

        def listed(m):
            said = re.findall(r'\d\d[a-z]?', m.group(2))
            unknown = [n for n in said if n not in by_number]
            if unknown:
                self.notes.append(f'no gallery picture numbered {", ".join(unknown)}: "{m.group(0)}"')
                return m.group(0)
            new = re.sub(r'\d\d[a-z]?', lambda n: str(by_number[n.group(0)]), m.group(2))
            return f'{m.group(1)}allery picture{"s" if len(said) > 1 else ""} {new}'

        md = re.sub(r'\b([Gg])allery pictures? (\d\d[a-z]?-[A-Za-z0-9-]+)(?:\.png)?', stem, md)
        return re.sub(r'\b([Gg])allery(?: [Pp]ictures?)? (\d\d[a-z]?(?:(?:, and |, | and | to )\d\d[a-z]?)*)(?![\w-])', listed, md)

    # ---- file names, when there is a repository to link to ----
    def names(self, md, kept):
        for i, code in enumerate(kept):
            inner = code[1:-1]
            if code.startswith('```') or not re.fullmatch(NAME, inner):
                continue
            full = self.find(inner, True)
            if full:
                kept[i] = f'[{code}]({self.url(full)})'
            elif re.search(r'\.(?:md|txt|json)$', inner) and posixpath.basename(inner) not in NOT_OURS:
                self.notes.append(f'file name with no file to link: {inner}')
        held = []

        def hold(m):
            held.append(m.group(0))
            return '\x03%d\x03' % (len(held) - 1)

        # what is a link or an address already stays as it is
        md = re.sub(r'!?' + TEXT + TARGET + r'|^\[[^\]]+\]:.*$|https?://[^\s)>\]]+', hold, md, flags=re.M)

        def bare(m):
            full = self.find(m.group(0), False)
            return f'[{m.group(0)}]({self.url(full)})' if full else m.group(0)

        def still(m):
            folder = os.path.join(self.root, 'docs', 'submission', self.app, 'stills')
            hits = [f for f in os.listdir(folder) if f.startswith(m.group(1) + '-')] if os.path.isdir(folder) else []
            return f'[{m.group(0)}]({self.url(f"docs/submission/{self.app}/stills/{hits[0]}")})' if len(hits) == 1 else m.group(0)

        def stem(m):
            full = f'docs/submission/{self.app}/stills/{m.group(1)}.png'
            return f'[{m.group(1)}]({self.url(full)})' if self.there(full) else m.group(0)

        md = re.sub(r'(?<![\w/.\[-])' + NAME + r'(?![\w/-])', bare, md)
        md = re.sub(r'\bstills/(\d\d)(?![\w-])', still, md)
        md = re.sub(r'\b(\d\d-[a-z0-9-]+)(?= in the stills folder)', stem, md)
        for i, text in enumerate(held):
            md = md.replace('\x03%d\x03' % i, text)
        return md

    # ---- tidy what dropped and replaced pictures leave behind ----
    def tidy(self, md):
        out = []
        for line in md.split('\n'):
            if DROP in line:
                rest = line.replace(DROP, '').strip()
                if not rest or (rest.startswith('|') and not rest.replace('|', '').strip()):
                    # a sentence that led to the picture must not end on a colon
                    for j in range(len(out) - 1, -1, -1):
                        if out[j].strip():
                            if out[j].rstrip().endswith(':'):
                                out[j] = out[j].rstrip()[:-1] + '.'
                            break
                    if rest:
                        out.append('\x04')  # an emptied table row
                    continue
                line = line.replace(DROP, '')
            out.append(line)
        # a table with no row left goes whole
        lines, i = [], 0
        while i < len(out):
            if i + 2 < len(out) and out[i].startswith('|') and re.fullmatch(r'\|[\s:|-]+\|', out[i + 1]) and out[i + 2] == '\x04':
                k = i + 2
                while k < len(out) and out[k] == '\x04':
                    k += 1
                if k >= len(out) or not out[k].startswith('|'):
                    i = k
                    continue
            if out[i] != '\x04':
                lines.append(out[i])
            i += 1
        # each gallery line is a paragraph of its own, or Markdown joins them
        spaced = []
        for line in lines:
            if line.startswith(SHOWN):
                spaced += ['', line, '']
            else:
                spaced.append(line)
        return re.sub(r'\n{3,}', '\n\n', '\n'.join(spaced).replace(SHOWN, '')).strip('\n') + '\n'

    def convert(self, md):
        md = md.replace('\r', '')
        md = re.sub(r'\A\s*# [^\n]*\n+', '', md)  # Devpost shows the title itself
        kept = []

        def keep(m):
            kept.append(m.group(0))
            return KEEP % (len(kept) - 1)

        md = CODE.sub(keep, md)
        md = self.numbers(md)
        md = HTML_IMAGE.sub(lambda m: self.picture('', m.group(1)) or m.group(0), md)
        md = HTML_LINK.sub(lambda m: self.link(m.group(2), m.group(1)) or m.group(0), md)
        # [name]: target lines that point inside the repository are written out where they are used
        local = {m.group(1).lower(): m.group(2) for m in DEFINITION.finditer(md) if not OUTSIDE.match(m.group(2))}
        md = DEFINITION.sub(lambda m: '' if m.group(1).lower() in local else m.group(0), md)
        for name, target in local.items():
            esc = re.escape(name)
            md = re.sub(r'!\[([^\]]*)\]\[' + esc + r'\]', lambda m: self.picture(m.group(1), target), md, flags=re.I)
            md = re.sub(r'\[([^\]]*)\]\[' + esc + r'\]', lambda m: self.link(m.group(1), target), md, flags=re.I)
        md = IMAGE.sub(lambda m: self.picture(m.group(1), m.group(2)) or m.group(0), md)
        md = LINK.sub(lambda m: self.link(m.group(1), m.group(2)) or m.group(0), md)
        if self.repo:
            md = self.names(md, kept)
        md = self.tidy(md)
        for i, code in enumerate(kept):
            md = md.replace(KEEP % i, code)
        return md


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--public-repo', help='https://github.com/OWNER/REPO: file names become links to it')
    p.add_argument('--inline-pictures', action='store_true', help='with --public-repo: pictures from the repository')
    p.add_argument('--branch', default='main')
    p.add_argument('--root', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'), help='the repository to read')
    p.add_argument('--out', help='write <out>/<app>/devpost-paste.md instead of beside the write ups')
    p.add_argument('--check', action='store_true', help='only say which copies do not match their write up')
    args = p.parse_args()

    base = os.path.join(args.root, 'docs', 'submission')
    apps = sorted(a for a in os.listdir(base) if os.path.isfile(os.path.join(base, a, 'devpost.md')))
    stale, broken, notes = [], [], []
    for app in apps:
        copy = Copy(args.root, app, args.public_repo, args.branch, args.inline_pictures)
        with io.open(os.path.join(base, app, 'devpost.md'), encoding='utf-8') as f:
            text = copy.convert(f.read())
        broken += [f'{app}: {t}' for t in copy.missing]
        notes += [f'{app}: {t}' for t in dict.fromkeys(copy.notes)]
        folder = os.path.join(args.out, app) if args.out else os.path.join(base, app)
        target = os.path.join(folder, 'devpost-paste.md')
        if args.check:
            old = io.open(target, encoding='utf-8').read().replace('\r', '') if os.path.isfile(target) else None
            if old != text:
                stale.append(app)
            continue
        os.makedirs(folder, exist_ok=True)
        with io.open(target, 'w', encoding='utf-8', newline='\n') as f:
            f.write(text)

    for line in broken:
        print('NO SUCH FILE', line)
    for line in notes:
        print('LOOK', line)
    if args.check:
        print(f'{len(stale)} of {len(apps)} copies are not up to date' + (': ' + ', '.join(stale) if stale else ''))
        sys.exit(1 if stale else 0)
    print(f'{len(apps)} copies written')
    if broken and args.public_repo:
        sys.exit(1)  # a link to a file that is not there would be dead too


if __name__ == '__main__':
    main()
