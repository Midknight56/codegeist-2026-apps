"""Checks docs/reports/app-rovo-values.md against the limits of the app.rovo manifest section.

Run:  python -I tools/check-app-rovo.py [values file]
Prints one FAIL line for each broken limit and exits 1. Prints OK and exits 0 when none is broken.

Limits from https://developer.atlassian.com/platform/forge/manifest-reference/ (#rovo), read 9 Dec 2026:
tag at most 8 characters; description at most 100; all keywords together at most 50; a skill name at most 55
characters, so that <tag>-<skill name> stays within 64. The apps and their skill names are read from the branch "main".
Ours, not Atlassian's: tags are small letters and digits and differ between apps; descriptions hold no dash; the
keywords stay within 50 even if a separator between them were counted (the page does not say).
"""
import pathlib
import re
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent.parent
DASHES = '-‐‑‒–—―'


def git(*args):
    return subprocess.run(['git', '-C', str(HERE), *args], capture_output=True, text=True, encoding='utf-8', check=True).stdout


def apps_and_skills():
    """{app: [skill names]} of every app on main that has a rovo:skill or rovo:mcp module."""
    out = {}
    for path in git('ls-tree', '-d', '--name-only', 'main', 'apps/').split():
        app = path.split('/')[1]
        manifest = git('show', f'main:apps/{app}/manifest.yml')
        if not re.search(r'^  rovo:(skill|mcp):', manifest, re.M):
            continue
        names = []
        for folder in re.findall(r'^\s+dir:\s*(skills/\S+)\s*$', manifest, re.M):
            skill = git('show', f'main:apps/{app}/{folder}/SKILL.md')
            names.append(re.search(r'^name:\s*(\S+)\s*$', skill, re.M).group(1))
        out[app] = names
    return out


def rows(text):
    """The table rows: | app | tag | description | keywords |"""
    found = {}
    for line in text.splitlines():
        cells = [c.strip() for c in line.strip().strip('|').split('|')] if line.startswith('|') else []
        if len(cells) == 4 and cells[0] not in ('app', '') and not set(cells[0]) <= {'-'}:
            found[cells[0]] = (cells[1], cells[2], [k.strip() for k in cells[3].split(',') if k.strip()])
    return found


def block(tag, description, keywords):
    return '\n'.join(['  rovo:', f'    tag: {tag}', f'    description: "{description}"', '    keywords:', *[f'      - {k}' for k in keywords]])


def check(text, skills):
    bad = []
    table = rows(text)
    for app in sorted(set(skills) - set(table)):
        bad.append(f'{app}: no row, but it has a rovo module')
    for app in sorted(set(table) - set(skills)):
        bad.append(f'{app}: a row for an app that has no rovo module on main')
    seen = {}
    yaml_blocks = dict(re.findall(r'^### (\S+)\r?\n\r?\n```yaml\r?\n(.*?)\r?\n```', text, re.M | re.S))
    for app, (tag, description, keywords) in table.items():
        if not re.fullmatch(r'[a-z0-9]{1,8}', tag):
            bad.append(f'{app}: tag "{tag}" is {len(tag)} characters; it must be 1 to 8 small letters or digits')
        if tag in seen:
            bad.append(f'{app}: tag "{tag}" is the tag of {seen[tag]} too')
        seen.setdefault(tag, app)
        if not description or len(description) > 100:
            bad.append(f'{app}: description is {len(description)} characters; at most 100')
        if any(d in description for d in DASHES):
            bad.append(f'{app}: description holds a dash')
        together = sum(len(k) for k in keywords)
        if not keywords:
            bad.append(f'{app}: no keywords')
        elif together + len(keywords) - 1 > 50:
            bad.append(f'{app}: keywords are {together} characters ({together + len(keywords) - 1} with a separator each); at most 50')
        for name in skills.get(app, []):
            if len(name) > 55 or len(f'{tag}-{name}') > 64:
                bad.append(f'{app}: skill "{name}" is {len(name)} characters, {len(tag) + 1 + len(name)} with the tag; at most 55 and 64')
        got = yaml_blocks.get(app, '').replace('\r', '')
        if got != block(tag, description, keywords):
            bad.append(f'{app}: its YAML block does not match its row')
    return bad


if __name__ == '__main__':
    target = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / 'docs' / 'reports' / 'app-rovo-values.md'
    skills = apps_and_skills()
    problems = check(target.read_text(encoding='utf-8'), skills)
    for p in problems:
        print('FAIL', p)
    if not problems:
        print(f'OK {len(skills)} apps, {sum(len(v) for v in skills.values())} skill names, within every limit')
    sys.exit(1 if problems else 0)
