"""Real teams' public saved filters on several public Jira sites, read anonymously, and the tickets each one drops today.

Each site lists every filter shared with anyone (GET /rest/api/2/filter/search). A filter is a candidate when it
excludes a value of a field that can be empty (component, labels, fixVersion or assignee, with != or NOT IN), has no
NOT ( ... ) around it, and does not write the empty guard for that field by hand.

For a candidate, every such clause on that field gets the guard: "clause" becomes "(clause OR field is EMPTY)". The
guarded filter holds every ticket the filter holds, plus the tickets it loses only because the field is empty. So
the dropped tickets are the guarded filter's tickets with the field empty, less the filter's own tickets with the
field empty (a ticket with the field set gets the same answer from both). Jira's own search lists both, and the
difference is exactly the tickets the filter drops today, with AND, OR and brackets. ("(guarded) AND NOT (as
written)" does not work: Jira's NOT also leaves out a ticket whose field is empty, the same trap. On Moodle's
"Filter for Community sites tickets" it returned 0 while the counts were 10,740 and 10,824.) The keys are paged and counted (at most 2,000 a filter, marked when cut), once as written and
once with "resolution = Unresolved" added. These sites are Jira Cloud, so the search is GET /rest/api/3/search/jql.
Nothing is written.
Read only, stdlib only.
  python tools/public-filter-scan.py <out.json>
"""
import json, re, sys, time, urllib.parse, urllib.request

H = {'User-Agent': 'queue-coverage-scan', 'Accept': 'application/json'}
SITES = ['https://issues.redhat.com', 'https://issues.liferay.com', 'https://jira.sonarsource.com', 'https://jira.sakaiproject.org',
         'https://jira.percona.com', 'https://jira.opendaylight.org', 'https://moodle.atlassian.net']
MAX_PAGES = 20          # at most 2,000 filters listed per site
MAX_CANDIDATES = 40     # at most 40 filters counted per site
FIELD = r'(component|labels|fixVersion|assignee)'
NEG = re.compile(r'\b' + FIELD + r'\s*(?:!=\s*("[^"]*"|\S+)|not\s+in\s*\([^)]*\))', re.I)
ORDER = re.compile(r'\border\s+by\b.*$', re.I | re.S)


def get(base, path, **q):
    u = f'{base}/rest/api/2/{path}?' + urllib.parse.urlencode(q)
    with urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=60) as r:
        return json.load(r)


KEY_CAP = 2000


def keys(base, jql):
    out, token = [], None
    while len(out) < KEY_CAP:
        time.sleep(0.5)
        q = {'jql': jql, 'maxResults': 100, 'fields': 'key'}
        if token:
            q['nextPageToken'] = token
        u = f'{base}/rest/api/3/search/jql?' + urllib.parse.urlencode(q)
        with urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=60) as r:
            d = json.load(r)
        out += [i['key'] for i in d.get('issues', [])]
        token = d.get('nextPageToken')
        if d.get('isLast', True) or not token:
            return out, False
    return out, True


def candidate(jql):
    body = ORDER.sub('', jql or '').strip()
    if not body or re.search(r'\bnot\s*\(', body, re.I):
        return None
    m = NEG.search(body)
    if not m:
        return None
    field = m.group(1)
    if re.search(r'\b' + field + r'\s*(is|=)\s*empty\b', body, re.I):
        return None
    same = re.compile(r'\b' + field + r'\s*(?:!=\s*("[^"]*"|\S+)|not\s+in\s*\([^)]*\))', re.I)
    guarded = same.sub(lambda x: f'({x.group(0)} OR {field} is EMPTY)', body)
    return {'field': field, 'clause': m.group(0), 'asWritten': body, 'guarded': guarded}


def main(out):
    report = {'read': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'how': __doc__.strip().split('\n\n')[1], 'sites': []}
    for base in SITES:
        site = {'site': base, 'listed': 0, 'publicFilters': None, 'candidates': [], 'errors': []}
        try:
            start = 0
            for _ in range(MAX_PAGES):
                d = get(base, 'filter/search', expand='jql', maxResults=100, startAt=start)
                site['publicFilters'] = d.get('total')
                for f in d.get('values', []):
                    site['listed'] += 1
                    c = candidate(f.get('jql', ''))
                    if c and len(site['candidates']) < MAX_CANDIDATES:
                        site['candidates'].append({'id': f['id'], 'name': f['name'], 'jql': f['jql'], **c})
                if d.get('isLast', True) or not d.get('values'):
                    break
                start += 100
                time.sleep(0.5)
        except Exception as e:
            site['errors'].append(f'list: {str(e)[:120]}')
        for c in site['candidates']:
            try:
                e = f"{c['field']} is EMPTY"
                gq, aq = f"({c['guarded']}) AND {e}", f"({c['asWritten']}) AND {e}"
                g, gcut = keys(base, gq)
                a, acut = keys(base, aq)
                go, gocut = keys(base, f'{gq} AND resolution = Unresolved')
                ao, aocut = keys(base, f'{aq} AND resolution = Unresolved')
                lost = sorted(set(g) - set(a))
                c.update({'guardedEmptyJql': gq, 'asWrittenEmptyJql': aq, 'drops': len(lost), 'dropsOpen': len(set(go) - set(ao)),
                          'dropsCut': gcut or acut or gocut or aocut, 'firstKeys': lost[:10]})
            except Exception as e:
                c['error'] = str(e)[:120]
        counted = [c for c in site['candidates'] if 'drops' in c]
        site['counted'] = len(counted)
        site['dropping'] = sum(1 for c in counted if c['drops'] > 0)
        site['ticketsDropped'] = sum(c['drops'] for c in counted)
        site['openTicketsDropped'] = sum(c['dropsOpen'] for c in counted)
        print(base, 'listed', site['listed'], 'of', site['publicFilters'], '| counted', site['counted'], '| dropping', site['dropping'],
              '| tickets', site['ticketsDropped'], '| open', site['openTicketsDropped'], '|', '; '.join(site['errors']), flush=True)
        report['sites'].append(site)
    json.dump(report, open(out, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main(sys.argv[1])
