"""Writes docs/submission/<app>/TEST-RUN.md for the three business apps from a fresh test run, and copies the proof and real data result files
next to it, so a judge who sees only the submission folder has them. Nothing is written when a test fails.

Run from the repository root: python tools/test-run-bz.py [in-good-order] [my-year] [step-out]   (no argument: all three)"""
import datetime, json, os, re, shutil, subprocess, sys

APPS = {
    'in-good-order': {
        'name': 'In Good Order',
        'engine': 'the checks on PDFs and photos, the message guard, the lock',
        'app': 'the Forge app: reads, panel, portal, Rovo actions, MCP tools, settings',
        'real': ['REAL-PDFS.md', 'REAL-PHOTOS.md', 'REAL-INCOMPLETE-FILES.md'],
        'data': ['real-chase-days.json'],
        'live': ['selftest-press-live.json'],
        'selfcheck_when': 'It was run on 10 December 2026 (UTC) on the last build, after every change to the monthly use limit and its screens.',
    },
    'my-year': {
        'name': 'My Year',
        'engine': 'the ledger, size rule, sentence checker, forgotten work, Say it stronger',
        'app': 'the Forge app: reads, draft, export, Rovo actions, MCP tools, reminder',
        'real': ['REAL-SENTENCES.md', 'REAL-YEARS.md'],
        'data': ['real-years-three.json', 'real-thirty-days.json'],
    },
    'step-out': {
        'name': 'Step Out',
        'engine': 'name matching, open declaration rule, deputy order, route check, look back, supplier list check',
        'app': 'the Forge app: panel, workflow rule, register, Rovo actions, MCP tools',
        'real': ['REAL-REGISTERS.md', 'REAL-REGISTERS-HELDOUT.md'],
        'data': ['real-registers-sources.json', 'real-registers-heldout-sources.json'],
        'live': ['selftest-conflict-live.json', 'selftest-enforce-live.json'],
    },
}

def run_tests(app):
    out = subprocess.run(f'npx vitest run apps/{app} packages/engines/{app} --testTimeout=60000 --reporter=json', shell=True, capture_output=True, text=True, encoding='utf-8')
    txt = out.stdout
    data = json.loads(txt[txt.index('{'):])
    rows = {'engine': [], 'app': []}
    failed = 0
    for f in sorted(data['testResults'], key=lambda r: r['name'].replace('\\', '/')):
        p = f['name'].replace('\\', '/')
        kind = 'app' if f'apps/{app}/' in p else 'engine' if f'packages/engines/{app}/' in p else None
        if not kind:
            continue
        rel = p[p.index('apps/'):] if kind == 'app' else p[p.index('packages/'):]
        n = sum(1 for t in f['assertionResults'] if t['status'] == 'passed')
        bad = sum(1 for t in f['assertionResults'] if t['status'] != 'passed')
        failed += bad
        rows[kind].append((rel, n, bad))
    return rows, failed

def first_part(path, limit=40):
    s = open(path, encoding='utf-8').read().replace('\r\n', '\n')
    parts = re.split(r'\n(?=## )', s)
    lines = parts[0].split('\n')
    return '\n'.join(lines[:limit]).rstrip() + '\n'

def forge_section(app):
    s = open(f'apps/{app}/test/PROOF.md', encoding='utf-8').read().replace('\r\n', '\n')
    a = s.index('## Inside Forge')
    b = s.index('## Automated tests')
    body = s[a + len('## Inside Forge'):b].strip('\n')
    return body.replace('\n### ', '\n#### ').replace('\n## ', '\n### ')

def live_check(app):
    """The live answer of a check that needs a person's hand in the browser first (Step Out: the function validator added by hand to the workflow)."""
    path = f'docs/reports/{app}/selftest-conflict-live.json'
    out = []
    if os.path.exists(path):
      d = json.load(open(path, encoding='utf-8'))
      out = ['## Live check of the function validator', '',
           'A site admin added the validator "Approver with a declared interest cannot move this (Step Out)" by hand to the transition "Mark as done" of the workflow "ITS: Jira Service Management default workflow" on the development site. The self check then made a work item in that project, with nobody pressing Hand over, and tried to move it to Done. The answers, as Jira gave them:', '',
           '| | Step | What came back |', '| --- | --- | --- |']
      for st in d['steps']:
        out.append(f"| {'pass' if st['ok'] else 'FAIL'} | {st['step']} | `{json.dumps(st['detail'], ensure_ascii=False)}` |")
      out += ['', 'Raw answer (`docs/reports/step-out/selftest-conflict-live.json`):', '', '```json', json.dumps(d, indent=1, ensure_ascii=False), '```', '']
    pp = f'docs/reports/{app}/selftest-press-live.json'
    if os.path.exists(pp):
        e = json.load(open(pp, encoding='utf-8'))
        out += ['## Live check of the admin press "Add the workflow rule"', '',
                'On the development site, on an existing service project the app did not make (Commercial Legal Service Desk, whose key was renamed, so its workflows carry the old key), the self check ran (10 December 2026, UTC) the real code path of the press on a temporary work item, read the rule back from Jira\'s own workflow, pressed again, and then put the project back. (The sample request in these checks takes the first request type of the project it is loaded into whose only required fields are the summary and the description: in ITS that is "Ask a question", in the project the app makes it is "Open a business account". The summary is "Open a business account (Harlow Mutual)" in both.) The answers:', '',
                '| | Step | What came back |', '| --- | --- | --- |']
        for st in e['steps']:
            out.append(f"| {'pass' if st['ok'] else 'FAIL'} | {st['step']} | `{json.dumps(st['detail'], ensure_ascii=False)[:300]}` |")
        out += ['', 'Before that, an admin had pressed the same button by hand on a request in that project (CLSD-6, 9 December 2026, development site), and tried "Mark as done" with the resolution Done. The panel with the answer, and Jira\'s own refusal:', '',
                '![The panel after the press: "The rule is on this project\'s workflow"](stills/press-rule-added-live.png)', '',
                '![Jira refuses Mark as done: "The documents are not complete. Open the Documents panel on this request."](stills/jira-refuses-done-live.png)', '',
                'Raw answer of the self check (`docs/reports/in-good-order/selftest-press-live.json`):', '', '```json', json.dumps(e, indent=1, ensure_ascii=False), '```', '']
    ep = f'docs/reports/{app}/selftest-enforce-live.json'
    if os.path.exists(ep):
        e = json.load(open(ep, encoding='utf-8'))
        out += ['## Live check of the one press (the app adds the function validator itself)', '',
                'On the development site, on a project (Commercial Legal Service Desk) that was not enforced, the self check pressed the one press, read the status, asked Jira to move a work item with a conflicted approver to Done with no Hand over, and then took the rule off. The answers, as Jira gave them:', '',
                '| | Step | What came back |', '| --- | --- | --- |']
        for st in e['steps']:
            out.append(f"| {'pass' if st['ok'] else 'FAIL'} | {st['step']} | `{json.dumps(st['detail'], ensure_ascii=False)[:420]}` |")
        out += ['', 'Raw answer (`docs/reports/step-out/selftest-enforce-live.json`):', '', '```json', json.dumps(e, indent=1, ensure_ascii=False), '```', '']
    return out

for app in (sys.argv[1:] or list(APPS)):
    cfg = APPS[app]
    rows, failed = run_tests(app)
    if failed:
        raise SystemExit(f'{app}: {failed} tests did not pass, nothing written')
    ne, na = sum(r[1] for r in rows['engine']), sum(r[1] for r in rows['app'])
    now = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d %H:%M UTC')
    md = [f'# {cfg["name"]}: test run, steps inside Forge and real data runs', '',
          f'Made by `tools/test-run-bz.py` on {now}, from a fresh run. Nothing is written when a test fails.', '',
          '## Tests, run fresh', '', '| Package | Folder | Passed | Failed |', '| --- | --- | --- | --- |',
          f'| Engine ({cfg["engine"]}) | `packages/engines/{app}` | {ne} | 0 |',
          f'| App ({cfg["app"]}) | `apps/{app}` | {na} | 0 |', f'| **All** | | **{ne + na}** | **0** |', '',
          'Per file:', '', '| File | Tests |', '| --- | --- |']
    for rel, n, _ in rows['engine'] + rows['app']:
        md.append(f'| `{rel}` | {n} |')
    md += ['', 'Every test by name is in `PROOF.md` in this folder.', '',
           '## Steps run inside Forge', '',
           'Copied from `PROOF.md`. The self check is a secured test function of the app that is removed from the production copy. ' + cfg.get('selfcheck_when', 'It was run after the last code change of the day.') + '',
           '', forge_section(app).strip('\n'), '', *live_check(app), '## Real data runs', '',
           'Each file below is in this folder. Its first part is copied here; the rest (method, limits, what it does not show) is in the file.', '']
    for name in cfg['real']:
        src = f'apps/{app}/test/{name}'
        md += [f'### `{name}`', '', first_part(src).rstrip(), '']
    md += ['## Files in this folder', '']
    for name in ['PROOF.md'] + cfg['real'] + cfg['data']:
        md.append(f'* `{name}`')
        shutil.copyfile(f'apps/{app}/test/{name}', f'docs/submission/{app}/{name}')
    # The raw answers of the live runs, so a judge who sees only the submission folder has them.
    for name in cfg.get('live', []):
        src = f'docs/reports/{app}/{name}'
        if os.path.exists(src):
            shutil.copyfile(src, f'docs/submission/{app}/{name}')
            md.append(f'* `{name}` (raw answer of a live run on the development site)')
    md.append('')
    open(f'docs/submission/{app}/TEST-RUN.md', 'w', encoding='utf-8').write('\n'.join(md))
    print(app, ne + na, 'tests, written')
