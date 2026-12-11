"""Rewrites the "Inside Forge" part of apps/<app>/test/PROOF.md from the raw answer of the app's self check (docs/reports/<app>/selftest-in-forge.json).
Run: python tools/proof-forge-bz.py <app> <date, e.g. "9 December 2026"> ["on a staging copy ..."]"""
import json, re, sys
app, date = sys.argv[1], sys.argv[2]
where = sys.argv[3] if len(sys.argv) > 3 else 'on the development site'
d = json.load(open(f'docs/reports/{app}/selftest-in-forge.json', encoding='utf-8'))
steps = d['steps']
def cell(x):
    t = x if isinstance(x, str) else json.dumps(x, ensure_ascii=False)
    t = t.replace('|', '/').replace('\n', ' ')
    return t if len(t) <= 220 else t[:217] + '...'
ok = sum(1 for s in steps if s['ok'])
rows = ['| | Step | What came back |', '| --- | --- | --- |'] + [f"| {'pass' if s['ok'] else 'FAIL'} | {s['step']} | {cell(s['detail'])} |" for s in steps]
section = f"## Inside Forge\n\nRun on {date}, {where}, by the app's own self check (a secured test function that is removed from the production copy).\n\n### The self check inside Forge: {ok} of {len(steps)} steps passed\n\n" + '\n'.join(rows) + '\n\n'
p = f'apps/{app}/test/PROOF.md'
s = open(p, encoding='utf-8').read().replace('\r\n', '\n')
a, b = s.index('## Inside Forge'), s.index('## Automated tests')
s = s[:a] + section + s[b:]
s = re.sub(r'\d+ of \d+ steps passed inside Forge', f'{ok} of {len(steps)} steps passed inside Forge', s, count=1)
s = re.sub(r'\n\d+ December 2026\.[^\n]*\n', f'\n{date}.\n', s, count=1)
open(p, 'w', encoding='utf-8').write(s)
print(app, ok, len(steps))
