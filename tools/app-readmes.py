"""Writes apps/<app>/README.md for each of the 12 apps: the app in one line, its "Judging criteria at a glance" block
copied from docs/submission/<app>/devpost.md (links fixed to work from the app folder), then how to build, test and
deploy it, and what is where.

  python tools/app-readmes.py           write the 12 READMEs
  python tools/app-readmes.py --check   only say which README is not up to date (exit 1 if one is not)
"""
import io
import os
import posixpath
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

APPS = {
    'before-install': 'Shows a reviewer only what changed in a package update, and ties the yes to that exact version.',
    'between-queues': 'Finds the tickets that no team queue takes, and tests a repaired queue rule on the same tickets before it is saved.',
    'cold-verdict': 'Reads temperature logger files and says release, hold or reject for a medicine lot, by seven written rules.',
    'fair-count': 'Compares the share each release has of a kind of ticket, so the biggest release is not blamed for everything.',
    'first-pass': 'Checks a mobile build against the store rules before Submit, and keeps the answers on the store forms true.',
    'in-good-order': 'Checks each document a customer sends to a service request, says which cannot be used and why, and asks once for what is missing.',
    'loan-home': 'Tracks the marks on museum loan objects, so a loan comes home with every mark accounted for.',
    'made-by': 'Keeps one record of how a game was made: where each asset came from, and who belongs in the credits.',
    'my-year': 'Counts your own finished work in Jira, and checks each line of a review draft against it.',
    'out-for-delivery': 'Wakes a Jira work item on the day the outside fix it waits for can be installed.',
    'step-out': 'Stops a person with a declared interest from approving, and hands the approval to someone else.',
    'support-clock': 'A register of software past its support date, where someone must sign for each exception.',
}
# browser walks that run the screens in Chrome on saved data (no Jira site), where the app has them
WALKS = {'cold-verdict': 'e2e:judges', 'loan-home': 'e2e:judges', 'made-by': 'e2e:judges'}
OUTSIDE = re.compile(r'^(https?:|mailto:|#|/)')
LINK = re.compile(r'(!?\[[^\]]*\]\()([^)\s]+)(\))')
REF_USE = re.compile(r'\]\[([^\]]+)\]')
DEFINITION = re.compile(r'^\[([^\]]+)\]:\s*(\S+)(.*)$', re.M)


def title(app):
    with io.open(os.path.join(ROOT, 'docs', 'submission', app, 'devpost.md'), encoding='utf-8') as f:
        return f.readline().lstrip('# ').strip()


def criteria(app):
    """The criteria block of the write up, with relative links made to work from apps/<app>/."""
    text = io.open(os.path.join(ROOT, 'docs', 'submission', app, 'devpost.md'), encoding='utf-8').read().replace('\r', '')
    m = re.search(r'^#+ Judging criteria at a glance\s*$', text, re.M | re.I)
    if not m:
        sys.exit(f'{app}: no "Judging criteria at a glance" heading in its devpost.md')
    rest = text[m.end():]
    end = re.search(r'^## ', rest, re.M)
    block = rest[:end.start() if end else len(rest)].strip('\n')

    def fix(target):
        if OUTSIDE.match(target):
            return target
        bare, _, frag = target.partition('#')
        path = posixpath.normpath(posixpath.join('docs/submission', app, bare))
        return posixpath.relpath(path, f'apps/{app}') + (f'#{frag}' if frag else '')

    block = LINK.sub(lambda x: x.group(1) + fix(x.group(2)) + x.group(3), block)
    # a bare file name in code quotes that lives beside the write up becomes a link that works from the app folder
    here = os.path.join(ROOT, 'docs', 'submission', app)

    def name_link(x):
        n = x.group(1)
        if '/' in n or not os.path.isfile(os.path.join(here, n)) or os.path.exists(os.path.join(ROOT, 'apps', app, n)):
            return x.group(0)
        return f'[`{n}`]({fix(n)})'
    block = re.sub(r'(?<!\[)`([\w.-]+\.(?:md|txt|json|pdf|csv))`(?!\])', name_link, block)
    # reference links used in the block, whose definitions sit elsewhere in the write up, come with it
    defs = {d.group(1).lower(): d for d in DEFINITION.finditer(text)}
    used = sorted({u.lower() for u in REF_USE.findall(block)} - {d.group(1).lower() for d in DEFINITION.finditer(block)})
    extra = [f'[{defs[u].group(1)}]: {fix(defs[u].group(2))}{defs[u].group(3)}' for u in used if u in defs]
    return '## Judging criteria at a glance\n\n' + block + ('\n\n' + '\n'.join(extra) if extra else '')


def layout(app):
    a = os.path.join(ROOT, 'apps', app)
    has = lambda p: os.path.exists(os.path.join(a, p))
    rows = []
    for d in ('server', 'src'):
        if has(d):
            rows.append(f'* `{d}/`: the server functions (Forge resolvers, Rovo actions, web triggers).')
    for d in sorted(os.listdir(os.path.join(a, 'static'))):
        rows.append(f'* `static/{d}/src/`: the screens (React).')
    if has('skills'):
        rows.append('* `skills/`: what the Rovo agent is told for each of its skills.')
    rows.append(f'* `../../packages/engines/{app}/`: the rules, with no screen and no network, and their tests.')
    rows.append('* `test/`: the app\'s own tests. `manifest.yml`: the Forge manifest (modules, scopes).')
    if has('JUDGES.md'):
        rows.append('* `JUDGES.md`: a short path to try it, and a full walk.')
    return '\n'.join(rows)


def readme(app):
    a = os.path.join(ROOT, 'apps', app)
    import json
    pkg = json.load(io.open(os.path.join(a, 'package.json'), encoding='utf-8'))
    name, scripts = pkg['name'], pkg.get('scripts', {})
    build = f'npm run build -w {name}' if 'build' in scripts else None
    product = 'jira' if app != 'my-year' else 'jira    # and again with --product confluence for pages (optional)'
    lines = [f'# {title(app)}', '', APPS[app], '', criteria(app), '', '## Try it without building', '',
             f'Install the published app from the link in [docs/submission/INSTALL-LINKS.md](../../docs/submission/INSTALL-LINKS.md), then follow [JUDGES.md](JUDGES.md).', '',
             '## Build and test', '',
             'From the root of the repository, with Node 24 or later:', '', '```bash', 'npm install']
    if build:
        lines.append(build)
    lines.append(f'npx vitest run apps/{app} packages/engines/{app}')
    lines.append('```')
    if app in WALKS:
        lines += ['', f'A walk through the screens in Chrome, on saved data with no Jira site: `npm run {WALKS[app]} -w {name}`.']
    lines += ['', '## Deploy your own copy', '',
              'You need the Forge CLI (`npm install -g @forge/cli`, version 16.1 or later) and a Jira site where you are an admin.', '',
              '```bash', f'cd apps/{app}', 'forge login', 'forge register', 'forge deploy -e development',
              f'forge install -e development --site <your-site>.atlassian.net --product {product}', '```', '',
              '`forge register` gives the copy an app id of your own, so it does not clash with the published app.', '',
              '## What is where', '', layout(app), '']
    return '\n'.join(lines)


def main():
    check = '--check' in sys.argv
    stale = []
    for app in APPS:
        p = os.path.join(ROOT, 'apps', app, 'README.md')
        text = readme(app)
        old = io.open(p, encoding='utf-8').read().replace('\r', '') if os.path.isfile(p) else None
        if old != text:
            stale.append(app)
            if not check:
                io.open(p, 'w', encoding='utf-8', newline='\n').write(text)
    if check:
        print(f'{len(stale)} of {len(APPS)} READMEs are not up to date' + (': ' + ', '.join(stale) if stale else ''))
        sys.exit(1 if stale else 0)
    print(f'{len(stale)} READMEs written')


if __name__ == '__main__':
    main()
