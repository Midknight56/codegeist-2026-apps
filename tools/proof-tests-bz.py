"""Rewrites the "Automated tests" part of apps/<app>/test/PROOF.md from a real test run (vitest json). Run: python tools/proof-tests-bz.py <app> [<app> ...]"""
import json, re, subprocess, sys, os, datetime

def run(app):
    out = subprocess.run(f'npx vitest run apps/{app} packages/engines/{app} --testTimeout=60000 --reporter=json', shell=True, capture_output=True, text=True, encoding='utf-8')
    txt = out.stdout
    data = json.loads(txt[txt.index('{'):])
    lines, own, eng, files = [], 0, 0, 0
    for f in sorted(data['testResults'], key=lambda r: r['name'].replace('\\', '/')):
        path = f['name'].replace('\\', '/')
        if f'apps/{app}/test/' in path:
            rel, kind = 'test/' + path.split(f'apps/{app}/test/')[1], 'own'
        elif f'packages/engines/{app}/test/' in path:
            rel, kind = 'engine/test/' + path.split(f'packages/engines/{app}/test/')[1], 'eng'
        else:
            continue
        files += 1
        for t in f['assertionResults']:
            if t['status'] != 'passed':
                raise SystemExit(f"not passed: {rel} {t['fullName']}")
            names = t['ancestorTitles'] + [t['title']]
            lines.append(f"    ✓ {rel} > {' > '.join(names)}")
            if kind == 'own': own += 1
            else: eng += 1
    return lines, own, eng, files

for app in sys.argv[1:]:
    p = f'apps/{app}/test/PROOF.md'
    s = open(p, encoding='utf-8').read().replace('\r\n', '\n')
    lines, own, eng, files = run(app)
    total = own + eng
    head, _, _ = s.partition('## Automated tests')
    day = datetime.datetime.now(datetime.timezone.utc)  # the clock TEST-RUN.md uses
    head = re.sub(r'\n\d+ December 2026[^\n]*\n', f'\n{day.day} December {day.year} (UTC). The automated tests below were run on this date. The steps inside Forge were run on the date given under "Inside Forge".\n', head, count=1)
    head = re.sub(r'and \d+ of \d+ automated tests passed(?: \([^)]*\))?\.', f'and {total} of {total} automated tests passed ({day.day} December, UTC).', head, count=1)
    body = f'''## Automated tests

    Test Files  {files} passed ({files})
    Tests  {total} passed ({total})

{own} tests are this app’s own (test/, beside this file) and {eng} are its checking engine’s (engine/test/). From the repository root:

    npx vitest run apps/{app} packages/engines/{app} --testTimeout=60000 --reporter=verbose

Every test, by file and name:

''' + '\n'.join(lines) + '\n'
    open(p, 'w', encoding='utf-8').write(head + body)
    print(app, total, own, eng, files)
