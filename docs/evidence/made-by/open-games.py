"""Matches the shipped asset files of two open source games against the licence records the games keep themselves.

Both projects require a record for their assets, so this is the careful case, not a careless one.
No file of either game is kept here and no person is named: only counts and file paths.

Get the file lists and records (no history, no art):
  git clone --depth 1 --filter=blob:none --no-checkout https://github.com/space-wizards/space-station-14 ss14
  git -C ss14 sparse-checkout set --no-cone meta.json attributions.yml && git -C ss14 checkout
  git clone --depth 1 --filter=blob:none --no-checkout https://github.com/wesnoth/wesnoth wesnoth
Run:  python -I docs/evidence/made-by/open-games.py <folder that holds ss14 and wesnoth>
"""
import collections, csv, fnmatch, io, json, os, re, subprocess, sys

ASSET = re.compile(r'\.(png|jpe?g|webp|gif|ogg|wav|mp3|flac|opus|ttf|otf|webm)$', re.I)
AUDIO = re.compile(r'\.(ogg|wav|mp3|flac|opus)$', re.I)


def git(repo, *args):
    return subprocess.run(['git', '-C', repo, *args], capture_output=True, check=True, encoding='utf-8').stdout


def ss14(repo):
    files = git(repo, 'ls-tree', '-r', '--name-only', 'HEAD').split('\n')
    assets = [f for f in files if f.startswith('Resources/') and ASSET.search(f)]
    meta, patterns = {}, collections.defaultdict(set)
    for f in files:
        if f.endswith('.rsi/meta.json'):
            with open(os.path.join(repo, f), encoding='utf-8-sig') as h:
                meta[os.path.dirname(f)] = json.load(h)
        elif f.startswith('Resources/') and f.endswith('attributions.yml'):
            with open(os.path.join(repo, f), encoding='utf-8-sig') as h:
                text = h.read()
            names = []
            for m in re.finditer(r'files:\s*\[(.*?)\]', text, re.S):
                names += [a or b for a, b in re.findall(r'["\']([^"\']+)["\']|([\w\-./*]+\.\w+)', m.group(1))]
            for m in re.finditer(r'files:[ \t]*(?:#[^\n]*)?\n((?:[ \t]*-[ \t]*[^\n]+\n?|[ \t]*#[^\n]*\n)+)', text):
                for line in m.group(1).split('\n'):
                    x = re.match(r'[ \t]*-[ \t]*["\']?([^"\'#:]+?)["\']?[ \t]*(#.*)?$', line)
                    if x:
                        names.append(x.group(1))
            # one quoted string sometimes holds two names
            patterns[os.path.dirname(f)].update(n.strip() for name in names for n in name.split(',') if n.strip())

    def recorded(path):
        folder = os.path.dirname(path)
        while folder.startswith('Resources'):
            rel = path[len(folder) + 1:]
            if any(rel == p or fnmatch.fnmatchcase(rel, p) for p in patterns.get(folder, ())):
                return True
            folder = os.path.dirname(folder)
        return False

    missing = []
    for a in assets:
        folder, name = os.path.split(a)
        if folder.endswith('.rsi'):
            m = meta.get(folder)
            named = {s.get('name', '') + '.png' for s in (m or {}).get('states', [])}
            if not m or not m.get('license') or not m.get('copyright') or name not in named:
                missing.append(a)
        elif not recorded(a):
            missing.append(a)
    return files, assets, missing


def wesnoth(repo):
    files = git(repo, 'ls-tree', '-r', '--name-only', 'HEAD').split('\n')
    rows = list(csv.reader(io.StringIO(git(repo, 'show', 'HEAD:copyrights.csv').lstrip('﻿'))))
    listed = {r[1]: r for r in rows[1:] if len(r) > 3}
    audio = [f for f in files if AUDIO.search(f) and f.startswith(('data/', 'sounds/', 'music/'))]
    return audio, [f for f in audio if f not in listed], [f for f in audio if f in listed and 'unknown' in listed[f][3].lower()]


def main(root):
    for name in ('ss14', 'wesnoth'):
        print('%s at commit %s' % (name, git(os.path.join(root, name), 'rev-parse', 'HEAD').strip()))
    files, assets, missing = ss14(os.path.join(root, 'ss14'))
    audio = [a for a in assets if AUDIO.search(a)]
    no_audio = [a for a in missing if AUDIO.search(a)]
    print('Space Station 14: %d shipped asset files, %d with no record (%.1f%%).' % (len(assets), len(missing), 100 * len(missing) / len(assets)))
    print('  sound: %d of %d with no record. Pictures and fonts: %d of %d.' % (len(no_audio), len(audio), len(missing) - len(no_audio), len(assets) - len(audio)))
    print('  files whose own name says placeholder: %d.' % sum(1 for a in assets if 'placeholder' in a.lower()))
    for folder, n in collections.Counter('/'.join(a.split('/')[:3]) for a in missing).most_common(6):
        print('    %s: %d' % (folder, n))
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ss14-no-record.txt'), 'w', encoding='utf-8', newline='\n') as h:
        h.write('\n'.join(missing) + '\n')
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ss14-assets.txt'), 'w', encoding='utf-8', newline='\n') as h:
        h.write('\n'.join(assets) + '\n')
    audio, no, unknown = wesnoth(os.path.join(root, 'wesnoth'))
    print('Battle for Wesnoth: %d sound files, %d not in copyrights.csv, %d listed with an author written as unknown.' % (len(audio), len(no), len(unknown)))


if __name__ == '__main__':
    main(sys.argv[1])
