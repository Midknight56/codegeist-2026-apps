"""The first screen's real case: XWiki's own release filter for 16.10.0, and the tickets it counted.

XWiki (jira.xwiki.org, public) keeps one dashboard per release. Its filter "Issues fixed in XWiki 16.10.0" (id 16837,
owned by that release's manager) is `component != "Development Issues only"` on the release's fixed tickets: the
release notes queue. The other queue is the plain opposite, the tickets only developers need. On 11 Feb 2025 a
contributor saw on the forum that the filter counted 65 and missed 3 tickets with no component; a maintainer set the
three components 69 to 71 minutes later. This tool rebuilds the release as the public saw it at 17:00 UTC that day:
each ticket's components from its change log, and without the 4 tickets that were still Confidential then (each
change log shows the security level lifted later). It also asks Jira's own search for 10 rules on 3 recent releases,
so the app's reader can be checked against Jira's answers on tickets that do have empty components today.

Read only, anonymous, stdlib only. Writes:
  src/fixtures/xwiki-release.json                        the 90 tickets the first screen runs on (key, made, type, components)
  docs/reports/between-queues/real/xwiki-16.10.0.json    the same with summaries and every change after the cut
  docs/reports/between-queues/real/xwiki-jira-rules.json Jira's own answers, for the test "the reader agrees with Jira"
  python tools/extract-xwiki.py
"""
import json, os, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
REAL = os.path.join(ROOT, 'docs', 'reports', 'between-queues', 'real')
B = 'https://jira.xwiki.org/rest/api/2/'
H = {'User-Agent': 'between-queues-research', 'Accept': 'application/json'}
FILTER_ID = '16837'
CUT = '2025-02-11T17:00:00Z'
DEV = 'Development Issues only'


def get(path, **q):
    u = B + path + ('?' + urllib.parse.urlencode(q) if q else '')
    for _ in range(3):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=60))
        except Exception as e:  # a slow page: try again
            err = e
            time.sleep(2)
    raise err


def search(jql, fields='components,issuetype,created,summary,security', expand=''):
    out, start = [], 0
    while True:
        d = get('search', jql=jql, fields=fields, maxResults=100, startAt=start, expand=expand)
        out += d['issues']
        start += len(d['issues'])
        time.sleep(0.2)
        if start >= d['total'] or not d['issues']:
            return out


def utc(s):  # Jira gives 2025-02-11T18:09:12.000+0100
    from datetime import datetime, timezone
    return datetime.strptime(s[:19] + s[23:], '%Y-%m-%dT%H:%M:%S%z').astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def main():
    f = get('filter/' + FILTER_ID)
    jql = f['jql']
    scope = jql.replace(f' AND component != "{DEV}"', '')
    issues = search(scope, expand='changelog')
    rows, hidden = [], []
    for i in issues:
        fl = i['fields']
        comps = [c['name'] for c in fl['components'] or []]
        then, changes, secret_then = list(comps), [], False
        for h in sorted(i['changelog']['histories'], key=lambda h: h['created'], reverse=True):
            at = utc(h['created'])
            if at <= CUT:
                break
            for it in h['items']:
                if it['field'] == 'Component':
                    changes.append({'at': at, 'from': it.get('fromString'), 'to': it.get('toString')})
                    if it.get('toString') in then:
                        then.remove(it['toString'])
                    if it.get('fromString'):
                        then.append(it['fromString'])
                if it['field'] == 'security' and it.get('fromString') and not it.get('toString'):
                    secret_then = True  # lifted after the cut, so hidden from the public at the cut
        row = {'key': i['key'], 'created': fl['created'][:10], 'type': fl['issuetype']['name'], 'summary': fl['summary'], 'components': sorted(then), 'componentsNow': sorted(comps), 'componentChangesAfterCut': changes}
        (hidden if secret_then else rows).append(row)
    rows.sort(key=lambda r: (r['key'].split('-')[0], int(r['key'].split('-')[1])))
    missing = [r['key'] for r in rows if not r['components']]
    dev = [r['key'] for r in rows if DEV in r['components']]
    counted = [r['key'] for r in rows if r['components'] and DEV not in r['components']]
    meta = {
        'id': 'xwiki', 'project': 'XWIKI', 'release': '16.10.0', 'asOf': CUT, 'read': time.strftime('%Y-%m-%d'),
        'filter': {'id': FILTER_ID, 'name': f['name'], 'jql': jql, 'url': 'https://jira.xwiki.org/rest/api/2/filter/' + FILTER_ID},
        'dashboard': 'https://jira.xwiki.org/secure/Dashboard.jspa?selectPageId=15815',
        'thread': 'https://forum.xwiki.org/t/issues-fixed-with-no-component-arent-counted-or-listed-in-release-dashboards/16442',
        'from': min(r['created'] for r in rows), 'to': max(r['created'] for r in rows),
    }
    fixture = dict(meta, tickets=[{'key': r['key'], 'created': r['created'], 'type': r['type'], 'components': r['components']} for r in rows])
    json.dump(fixture, open(os.path.join(HERE, '..', 'src', 'fixtures', 'xwiki-release.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    full = dict(meta, counts={'tickets': len(rows), 'counted': len(counted), 'developersOnly': len(dev), 'missing': len(missing), 'hiddenAtCut': len(hidden)}, missing=missing, hiddenAtCut=[r['key'] for r in hidden], tickets=rows)
    json.dump(full, open(os.path.join(REAL, 'xwiki-16.10.0.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print('release', len(rows), 'tickets; counted', len(counted), 'developers only', len(dev), 'missing', missing, 'hidden at the cut', [r['key'] for r in hidden])

    # Jira's own answers on 3 recent releases whose filters drop tickets today
    s2 = 'resolution = Fixed AND project in (XCOMMONS, XRENDERING, XWIKI) AND fixVersion in (17.4.6, 17.7.0-rc-1, 17.7.0, 17.9.0-rc-1, 17.9.0)'
    tickets = search(s2, fields='components,issuetype')
    rules = [
        f'component = "{DEV}"', f'component != "{DEV}"', f'component != "{DEV}" OR component is EMPTY', 'component is EMPTY',
        'component is not EMPTY', f'component in ("{DEV}", "Old Core")', f'component not in ("{DEV}", "Old Core")',
        f'component = "{DEV}" OR issuetype = Task', f'component != "{DEV}" AND issuetype != Task', f'issuetype = Bug AND component != "{DEV}" OR component is EMPTY',
    ]
    answers = []
    for r in rules:
        keys = sorted(i['key'] for i in search(f'({s2}) AND ({r})', fields='key'))
        answers.append({'rule': r, 'keys': keys})
    jr = {'site': 'jira.xwiki.org', 'read': time.strftime('%Y-%m-%d'), 'scope': s2,
          'tickets': [{'key': i['key'], 'type': i['fields']['issuetype']['name'], 'components': sorted(c['name'] for c in i['fields']['components'] or [])} for i in tickets],
          'answers': answers}
    json.dump(jr, open(os.path.join(REAL, 'xwiki-jira-rules.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print('jira rules', len(rules), 'on', len(tickets), 'tickets,', sum(1 for t in jr['tickets'] if not t['components']), 'with no component')


if __name__ == '__main__':
    main()
