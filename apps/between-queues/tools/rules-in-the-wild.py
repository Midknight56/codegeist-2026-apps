"""Count real JQL rules in public code that leave a value out with != or NOT IN, and whether they also take the
empty value back with "is EMPTY".

Jira's != and NOT IN never match a ticket where the field is empty. So a rule like
`project = X AND component != UI` silently drops every ticket with no component, unless it adds
`OR component is EMPTY` (or the same with "is null").

Source: GitHub code search (REST /search/code), then the file itself at the found commit. One line is one rule:
a line counts when it holds a negative clause on the field. It is "repaired" when the same line also names that
field with "is EMPTY", "is null", "= EMPTY" or "= null". The heuristic and its checked error are in the report.

  python tools/rules-in-the-wild.py <out.json>
Needs gh signed in (read only calls). Standard library and gh only.
"""
import json, re, subprocess, sys, time, base64, datetime, urllib.parse
from concurrent.futures import ThreadPoolExecutor

FIELDS = {
    'assignee': ['"AND assignee !="', '"AND assignee not in"', '"assignee != currentUser"'],
    'component': ['"AND component !="', '"AND component not in"'],
    'labels': ['"AND labels !="', '"AND labels not in"'],
    'priority': ['"AND priority !="', '"AND priority not in"'],
    'fixVersion': ['"AND fixVersion !="', '"AND fixVersion not in"'],
    'status': ['"AND status !="', '"AND status not in"'],
}
ALIASES = {'component': r'components?', 'labels': r'labels?', 'fixVersion': r'fix ?versions?', 'assignee': r'assignee',
           'priority': r'priority', 'status': r'status'}
PAGES = 2
FILES_PER_FIELD = 150  # files read per field, in search order; the cap is in the report


def gh(path, accept=None):
    cmd = ['gh', 'api', path]
    if accept:
        cmd += ['-H', f'Accept: {accept}']
    for attempt in range(4):
        r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', timeout=90)
        if r.returncode == 0:
            return json.loads(r.stdout)
        if 'rate limit' in (r.stderr + r.stdout).lower():
            time.sleep(65)
            continue
        return {'error': (r.stderr or r.stdout)[:300]}
    return {'error': 'rate limited'}


def main(out):
    hits, searches, files = {}, [], {}
    for field, queries in FIELDS.items():
        for qtext in queries:
            for page in range(1, PAGES + 1):
                q = urllib.parse.quote(qtext)
                res = gh(f'search/code?q={q}&per_page=100&page={page}')
                time.sleep(7)  # code search: 10 requests a minute
                items = res.get('items', [])
                searches.append({'field': field, 'q': qtext, 'page': page, 'total_count': res.get('total_count'), 'got': len(items), 'error': res.get('error')})
                print(field, qtext, page, res.get('total_count'), len(items), flush=True)
                for it in items:
                    key = (it['repository']['full_name'], it['path'], it['sha'])
                    hits.setdefault(key, set()).add(field)
                if len(items) < 100:
                    break
    rules = []
    per = {}
    chosen = []
    for key, fields in hits.items():
        keep = [f for f in fields if per.get(f, 0) < FILES_PER_FIELD]
        if not keep:
            continue
        for f in keep:
            per[f] = per.get(f, 0) + 1
        chosen.append((key, set(keep)))
    with ThreadPoolExecutor(8) as pool:
        blobs = list(pool.map(lambda kf: gh(f'repos/{kf[0][0]}/git/blobs/{kf[0][2]}'), chosen))
    for ((repo, path, sha), fields), blob in zip(chosen, blobs):
        if 'content' not in blob:
            files[f'{repo}/{path}'] = {'error': blob.get('error')}
            continue
        text = base64.b64decode(blob['content']).decode('utf-8', 'replace')
        files[f'{repo}/{path}'] = {'sha': sha, 'lines': text.count('\n') + 1}
        for n, line in enumerate(text.splitlines(), 1):
            for field in fields:
                a = ALIASES[field]
                neg = re.search(rf'\b{a}\b\s*(!=|not\s+in\b)', line, re.I)
                if not neg:
                    continue
                fixed = re.search(rf'\b{a}\b\s*(is\s+(EMPTY|null)\b|=\s*(EMPTY|null)\b)', line, re.I)
                rules.append({'repo': repo, 'path': path, 'blob': sha, 'line': n, 'field': field,
                              'text': line.strip()[:400], 'repaired': bool(fixed),
                              'url': f'https://github.com/{repo}/blob/HEAD/{path}#L{n}'})
    by = {}
    for r in rules:
        b = by.setdefault(r['field'], {'rules': 0, 'repaired': 0, 'repos': set()})
        b['rules'] += 1
        b['repaired'] += r['repaired']
        b['repos'].add(r['repo'])
    summary = {f: {'rules': v['rules'], 'repaired': v['repaired'], 'leaky': v['rules'] - v['repaired'], 'repos': len(v['repos'])} for f, v in by.items()}
    json.dump({'read': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'), 'summary': summary,
               'searches': searches, 'files': files, 'rules': rules}, open(out, 'w', encoding='utf-8'), indent=1)
    print(json.dumps(summary, indent=1))


if __name__ == '__main__':
    main(sys.argv[1])
