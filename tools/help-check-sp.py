"""Checks docs/submission/<app>/help.md for seven apps against docs/lanes/HELP-PAGES.md: word count, no contest words,
no dashes between words, no emoji, the privacy link and the contact. Also that each quoted screen text is in the code.
Run from the repo root:  python tools/help-check-sp.py"""
import glob
import io
import re
import sys

APPS = ['made-by', 'cold-verdict', 'loan-home', 'first-pass', 'support-clock', 'fair-count', 'before-install']
SECTIONS = ['What it does', 'Install', 'First steps', 'The Rovo agent', 'Settings', 'Remove the sample and uninstall', 'Privacy', 'Contact']


def read(path):
    return io.open(path, encoding='utf-8', errors='replace').read()


def plain(text):
    """the code with quotes and spacing made even, so a sentence can be looked for"""
    return re.sub(r'\s+', ' ', text.replace('\\"', '"').replace("\\'", "'").replace('&apos;', "'"))


bad = []
for app in APPS:
    text = read(f'docs/submission/{app}/help.md').replace('\r\n', '\n')
    words = len(re.sub(r'^[#*]+\s*', '', text, flags=re.M).split())
    if not 500 <= words <= 900:
        bad.append(f'{app}: {words} words')
    for s in SECTIONS:
        if f'## {s}' not in text:
            bad.append(f'{app}: no section "{s}"')
    for w in re.findall(r'\b(judges?|contest|hackathon|codegeist|demo|film(?:ing)?)\b', text.replace('Judge a file', ''), re.I):
        bad.append(f'{app}: the word "{w}"')
    prose = re.sub(r'`[^`]*`|https?://\S+|\S+@\S+', '', text)
    bad += [f'{app}: dash in "{d}"' for d in re.findall(r'\S*\w[-–—]\w\S*|\S*[–—]\S*', prose)]
    bad += [f'{app}: not plain text: {c!r}' for c in sorted(set(re.findall(r'[^\x00-\x7f]', text)))]
    if f'https://midknightltd.com/legal/{app}-privacy' not in text or 'adrian@midknightltd.com' not in text:
        bad.append(f'{app}: the privacy link or the contact is missing')
    files = glob.glob(f'apps/{app}/static/**/src/*.ts*', recursive=True) + glob.glob(f'apps/{app}/server/*.ts') + glob.glob(f'apps/{app}/manifest.yml') + glob.glob(f'packages/engines/{app}/src/*.ts')
    code = plain(' '.join(read(f) for f in files)).replace('"safe"', 'safe')
    # every pair of quotes first, then the long ones: a short quoted word must not shift the pairing
    quoted = [q for q in re.findall(r'"([^"\n]*)"', text.replace('"safe"', 'safe')) if len(q) >= 12]
    missing = [q for q in quoted if plain(q).rstrip('.') not in code]
    print(f'{app}: {words} words, {len(quoted)} quoted screen texts, {len(missing)} not found as written')
    bad += [f'{app}: not in the code as written: "{q}"' for q in missing]
print('\n'.join(bad) if bad else 'all seven pages pass')
sys.exit(1 if bad else 0)
