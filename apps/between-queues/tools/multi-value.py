"""How Jira reads != and NOT IN on a field that holds many values (component, labels, fixVersion).

One public site, Apache's Jira, read with its own search and maxResults=0 (counts only, no ticket data).
If != meant "has a value other than X", a ticket with both fs and common would match "component != common".
Jira counts it out: fs AND != common equals fs minus (fs AND common). So != means "does not contain".
The engine's possible tickets (packages/engines/between-queues/src/possible.ts, MULTI) follow this.

Usage: python apps/between-queues/tools/multi-value.py docs/reports/between-queues/real/multi-value.json
"""
import json, sys, time, urllib.parse, urllib.request, datetime

UA = 'queue-leak-survey/1.0'
HOST = 'issues.apache.org/jira'
TRIPLES = [  # (both, first and not second, first only)
    ('component = common', 'component = fs'),
    ('labels = pull-request-available', 'labels = newbie'),
    ('fixVersion = 3.3.6', 'fixVersion = 3.4.0'),
]


def count(jql):
    url = f'https://{HOST}/rest/api/2/search?' + urllib.parse.urlencode({'jql': jql, 'maxResults': 0})
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json'})
    with urllib.request.urlopen(req, timeout=60) as r:
        total = json.loads(r.read().decode('utf-8'))['total']
    time.sleep(1)
    return total


def main(out):
    counts, checks = [], []
    for other, base in TRIPLES:
        field, _, value = other.partition(' = ')
        p = 'project = HADOOP AND '
        rules = [p + f'{other} AND {base}', p + f'{base} AND {field} != {value}', p + base]
        if field == 'component':
            rules += [p + f'{base} AND component not in ({value})', p + f'{base} AND NOT ({other})']
        got = {j: count(j) for j in rules}
        counts += [{'jql': j, 'total': n} for j, n in got.items()]
        both, ne, whole = (got[r] for r in rules[:3])
        checks.append({'field': field, 'both': both, 'not_equal': ne, 'whole': whole, 'does_not_contain': whole - both == ne})
    doc = {'site': HOST, 'read': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'counts': counts, 'checks': checks}
    json.dump(doc, open(out, 'w', encoding='utf-8'), indent=1)
    for c in checks:
        print(c)


if __name__ == '__main__':
    main(sys.argv[1])
