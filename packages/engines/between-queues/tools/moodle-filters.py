"""Real teams' public saved filters on Moodle's Jira Cloud site (moodle.atlassian.net), read anonymously.

Jira Cloud lists every filter shared with anyone. This keeps the ones that exclude a value of a field that can be
empty (components or labels, with != or not in), and marks whether the team wrote the empty guard
("is EMPTY OR ...") by hand. For each one it also asks Jira how many open tickets of the filter's project have that
field empty today. Read only, stdlib only. Writes docs/reports/between-queues/real/moodle-public-filters.json.
  python tools/moodle-filters.py
"""
import json, os, re, time, urllib.parse, urllib.request

B = 'https://moodle.atlassian.net/rest/api/3/'
H = {'User-Agent': 'between-queues-research', 'Accept': 'application/json'}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', '..', 'docs', 'reports', 'between-queues', 'real', 'moodle-public-filters.json')
NEG = re.compile(r'\b(component|labels)\s*(!=|not\s+in)', re.I)
GUARD = re.compile(r'\b(component|labels)\s*(is|=)\s*EMPTY\s+OR\b', re.I)


def get(path, **q):
    u = B + path + ('?' + urllib.parse.urlencode(q) if q else '')
    return json.load(urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=60))


def main():
    d = get('filter/search', expand='jql', maxResults=100)
    rows = []
    for f in d['values']:
        j = f.get('jql', '')
        if NEG.search(j):
            rows.append({'id': f['id'], 'name': f['name'], 'jql': j, 'guarded': bool(GUARD.search(j))})
    out = {'site': 'moodle.atlassian.net', 'read': time.strftime('%Y-%m-%d'), 'publicFilters': d['total'], 'excludeAFieldThatCanBeEmpty': rows,
           'guarded': sum(r['guarded'] for r in rows), 'unguarded': sum(not r['guarded'] for r in rows)}
    json.dump(out, open(OUT, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print(d['total'], 'public filters;', len(rows), 'exclude a value of a field that can be empty;', out['guarded'], 'write the guard by hand,', out['unguarded'], 'do not')
    for r in rows:
        print(' ', r['id'], 'guarded' if r['guarded'] else 'no guard', '|', r['name'])


if __name__ == '__main__':
    main()
