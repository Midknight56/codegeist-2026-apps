"""Checks the help pages against docs/lanes/HELP-PAGES.md: 500 to 900 words, no dashes between words, no banned words, every
section, every quoted screen block and quoted button really in the app's code. Run from the repo root:  python tools/help-check-bz.py"""
import glob, io, re, sys

SECTIONS = ['What it does', 'Install', 'First steps', 'Everyday use', 'The Rovo agent', 'Settings', 'Remove the sample and uninstall', 'Privacy', 'Contact']
bad = []
for app, page in [('in-good-order', 'help'), ('my-year', 'help'), ('my-year', 'help-listing'), ('step-out', 'help')]:
    # help-listing is the page of the Marketplace copy, which works with Jira only.
    text = io.open(f'docs/submission/{app}/{page}.md', encoding='utf-8').read().replace('\r\n', '\n')
    code = ''
    for pattern in [f'apps/{app}/static/ui/src/*.ts*', f'apps/{app}/manifest.yml']:
        for f in glob.glob(pattern):
            if 'bridge-' not in f:
                code += io.open(f, encoding='utf-8').read()
    code = code.replace("\\'", "'")
    words = len(re.findall(r"[A-Za-z0-9][A-Za-z0-9'.@:/]*", re.sub(r'https://\S+', 'link', text)))
    print(f'{app}: {words} words')
    if not 500 <= words <= 900:
        bad.append(f'{app}: {words} words, not 500 to 900')
    heads = re.findall(r'^## (.+)$', text, re.M)
    if heads != SECTIONS:
        bad.append(f'{app}: sections are {heads}')
    plain = re.sub(r'https://\S+', '', text)
    bad += [f'{app}: dash in "{d}"' for d in re.findall(r'\S*\w[-–—]\w\S*|\S*[–—]\S*', plain)]
    bad += [f'{app}: banned word "{w}"' for w in re.findall(r'(?i)\b(judges?|contest|hackathon|codegeist|demo)\b', text)]
    if page == 'help-listing':
        bad += [f'{app}: speaks of "{w}", which the listing copy hides' for w in re.findall(r'(?i)\b(wiki|confluence|pages? you (?:wrote|improved))\b', text)]
    blocks = re.findall(r'^> (.+)$', text, re.M)
    missing = [b for b in blocks if b not in code]
    quoted = [q for q in re.findall(r'"([^"\n]{3,60})"', re.sub(r'^> .*$', '', text, flags=re.M))]
    missing += [q for q in quoted if q not in code]
    print(f'{app}: {len(blocks)} screen blocks and {len(quoted)} quoted words checked against the code')
    bad += [f'{app}: not found in the code: "{m}"' for m in missing]
print('\n'.join(bad) if bad else 'all rules met')
sys.exit(1 if bad else 0)
