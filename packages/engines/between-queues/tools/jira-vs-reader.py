"""Ask Jira itself which of the public week's 10 Hadoop tickets each first-screen rule matches.

Writes docs/reports/between-queues/real/hadoop-week-jira-rules.json: for every rule, the exact search sent to
issues.apache.org (public, no sign in), its HTTP status and the keys Jira returned, plus each ticket's live
components and work type. The engine test "the reader agrees with Jira" runs the app's own reader on those same
fields and expects the same keys.
"""
import json, sys, urllib.parse, urllib.request
from datetime import date

KEYS = ['HADOOP-16295', 'HADOOP-16296', 'HADOOP-16297', 'HADOOP-16298', 'HADOOP-16300',
        'HADOOP-16303', 'HADOOP-16304', 'HADOOP-16305', 'HADOOP-16308', 'HADOOP-16309']
RULES = [
    'component = common',
    'component != common',
    'component != common OR component is EMPTY',
    'component = common OR issuetype = Bug',
    'component != common AND issuetype != Bug',
    'component != common AND issuetype != Bug OR component is EMPTY OR issuetype is EMPTY',
    '(component != common OR component is EMPTY) AND issuetype != Bug',
    'component in (build, "fs/s3", security, test, util)',
]
BASE = 'https://issues.apache.org/jira/rest/api/2/search'
IN = 'key in (' + ', '.join(KEYS) + ')'

def search(jql, fields):
    q = urllib.parse.urlencode({'jql': jql, 'fields': fields, 'maxResults': 50})
    req = urllib.request.Request(f'{BASE}?{q}', headers={'Accept': 'application/json', 'User-Agent': 'queue-rule-check/1.0'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.status, json.load(r)

status, body = search(IN + ' ORDER BY key', 'components,issuetype')
tickets = [{'key': i['key'], 'type': i['fields']['issuetype']['name'], 'components': [c['name'] for c in i['fields']['components']]} for i in body['issues']]
rows = []
for rule in RULES:
    jql = f'{IN} AND ({rule}) ORDER BY key'
    st, b = search(jql, 'key')
    rows.append({'rule': rule, 'jql': jql, 'status': st, 'keys': [i['key'] for i in b['issues']]})
out = {'read': date.today().isoformat(), 'site': 'https://issues.apache.org/jira', 'why': 'The rules on the first screen, run by Jira itself on the same 10 tickets, so the app\'s own reader can be checked against Jira.',
       'fields': {'jql': IN + ' ORDER BY key', 'status': status, 'tickets': tickets}, 'rules': rows}
json.dump(out, open(sys.argv[1], 'w', encoding='utf-8'), indent=1)
print(status, [r['status'] for r in rows])
for r in rows: print(len(r['keys']), r['rule'])
