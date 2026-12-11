"""Measure the queue leak on real public Jira sites, with Jira's own search.

For each site, project and field, the scope is the project's open work (`project = P AND resolution = Unresolved`,
or every ticket for the field resolution). X is the field's most common value in a sample page of that scope. Then
Jira counts, with maxResults=0 (counts only, no ticket data):

  total     the scope
  a         scope AND F = X                      (queue 1)
  b         scope AND F != X                     (queue 2, the usual "everything else")
  both      scope AND F = X AND F != X           (a ticket in both)
  empty     scope AND F is EMPTY
  b_fix     scope AND (F != X OR F is EMPTY)     (queue 2 after the app's repair)
  both_fix  scope AND F = X AND (F != X OR F is EMPTY)

neither = total - a - b + both, and the same after the repair. Every request and answer is kept in the raw file.
Names of people are never stored: for assignee the value is replaced by "top assignee" in the saved query text.

  python tools/leak-survey.py <out.json>
Standard library only. One request a second.
"""
import json, sys, time, urllib.parse, urllib.request, collections, datetime

UA = 'queue-leak-survey/1.0'
SITES = {
    'issues.apache.org/jira': ['KAFKA', 'SPARK', 'HIVE', 'FLINK', 'CASSANDRA', 'HBASE', 'CAMEL', 'HADOOP'],
    'jira.atlassian.com': ['JRACLOUD', 'JSWCLOUD', 'CONFCLOUD', 'JSDCLOUD', 'JRASERVER'],
    'jira.mongodb.org': ['SERVER', 'DOCS', 'JAVA', 'PYTHON'],
    'jira.mariadb.org': ['MDEV', 'CONC', 'MXS'],
    'jira.xwiki.org': ['XWIKI', 'XCOMMONS', 'XRENDERING'],
}
FIELDS = {  # JQL name, field id in the search answer
    'assignee': ('assignee', 'assignee'),
    'component': ('component', 'components'),
    'fixVersion': ('fixVersion', 'fixVersions'),
    'labels': ('labels', 'labels'),
    'priority': ('priority', 'priority'),
}
log = []


def get(host, params):
    url = f'https://{host}/rest/api/2/search?' + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json'})
    t = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            body = json.loads(r.read().decode('utf-8'))
            status = r.status
    except urllib.error.HTTPError as e:
        body, status = {'error': e.read().decode('utf-8', 'replace')[:300]}, e.code
    except Exception as e:  # network
        body, status = {'error': str(e)[:300]}, 0
    time.sleep(1)
    return status, body, t


def q(v):
    return '"' + str(v).replace('\\', '\\\\').replace('"', '\\"') + '"'


def count(host, jql, shown):
    status, body, t = get(host, {'jql': jql, 'maxResults': 0})
    n = body.get('total') if status == 200 else None
    log.append({'host': host, 'jql': shown, 'status': status, 'total': n, 'at': t, **({'error': body.get('error')} if n is None else {})})
    return n


def values(field_id, issue):
    v = issue['fields'].get(field_id)
    if v is None:
        return []
    items = v if isinstance(v, list) else [v]
    return [i if isinstance(i, str) else (i.get('name') or i.get('displayName') or i.get('key')) for i in items]


def main(out):
    rows = []
    for host, projects in SITES.items():
        for p in projects:
            scope = f'project = {p} AND resolution = Unresolved'
            ids = ','.join(f[1] for f in FIELDS.values())
            status, page, t = get(host, {'jql': scope + ' ORDER BY created DESC', 'maxResults': 100, 'fields': ids})
            log.append({'host': host, 'jql': scope + ' ORDER BY created DESC (sample page of 100, field values only)', 'status': status, 'at': t, 'sampled': len(page.get('issues', [])) if status == 200 else 0})
            if status != 200 or not page.get('issues'):
                continue
            for name, (jf, fid) in FIELDS.items():
                common = collections.Counter(x for i in page['issues'] for x in values(fid, i) if x)
                if not common:
                    rows.append({'host': host, 'project': p, 'field': name, 'skipped': 'no value in the sample page'})
                    continue
                x = common.most_common(1)[0][0]
                shownx = 'top assignee' if name == 'assignee' else x
                c = {}
                for key, cond in [('total', ''), ('a', f'{jf} = {q(x)}'), ('b', f'{jf} != {q(x)}'),
                                  ('both', f'{jf} = {q(x)} AND {jf} != {q(x)}'), ('empty', f'{jf} is EMPTY'),
                                  ('b_fix', f'({jf} != {q(x)} OR {jf} is EMPTY)'),
                                  ('both_fix', f'{jf} = {q(x)} AND ({jf} != {q(x)} OR {jf} is EMPTY)')]:
                    jql = scope + (f' AND {cond}' if cond else '')
                    c[key] = count(host, jql, jql.replace(q(x), q(shownx)) if name == 'assignee' else jql)
                    if c[key] is None:
                        break
                if any(v is None for v in c.values()) or len(c) < 7:
                    rows.append({'host': host, 'project': p, 'field': name, 'value': shownx, 'skipped': 'a count failed', **c})
                    continue
                row = {'host': host, 'project': p, 'field': name, 'value': shownx, **c}
                row['neither'] = c['total'] - c['a'] - c['b'] + c['both']
                row['neither_fix'] = c['total'] - c['a'] - c['b_fix'] + c['both_fix']
                rows.append(row)
                print(host, p, name, {k: row[k] for k in ('total', 'a', 'b', 'both', 'empty', 'neither', 'neither_fix', 'both_fix')}, flush=True)
            json.dump({'read': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'), 'rows': rows, 'requests': log}, open(out, 'w', encoding='utf-8'), indent=1)
    json.dump({'read': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'), 'rows': rows, 'requests': log}, open(out, 'w', encoding='utf-8'), indent=1)


if __name__ == '__main__':
    main(sys.argv[1])
