"""Open tickets in neither queue today, on XWiki's own release notes pair.

XWiki's release filters split each release with `component = "Development Issues only"` (developers only) and
`component != "Development Issues only"` (the release notes). This asks Jira's own search, at jira.xwiki.org, for the
open tickets already planned for a coming release, and how many each rule keeps. A ticket with no component is in
neither: when it is fixed, the release notes leave it out. Read only, anonymous, stdlib only, 4 requests. Writes
docs/submission/between-queues/raw/xwiki-open-neither.json.
  python packages/engines/between-queues/tools/xwiki-open-neither.py
"""
import json, os, datetime, urllib.request, urllib.parse
H = {'User-Agent': 'between-queues-research', 'Accept': 'application/json'}
def search(jql):
    u = 'https://jira.xwiki.org/rest/api/2/search?' + urllib.parse.urlencode({'jql': jql, 'maxResults': 100, 'fields': 'fixVersions,summary'})
    return json.loads(urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=60).read())
scope = 'project in (XWIKI, XCOMMONS, XRENDERING) AND resolution = Unresolved AND fixVersion in unreleasedVersions()'
rules = {'developersOnly': 'component = "Development Issues only"', 'releaseNotes': 'component != "Development Issues only"'}
res = {'site': 'jira.xwiki.org', 'read': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d %H:%M UTC'), 'scope': scope,
       'inScope': search(scope)['total'], 'rules': {k: {'rule': r, 'keeps': search(f'{scope} AND {r}')['total']} for k, r in rules.items()}}
gap = search(f'{scope} AND component is EMPTY')
res['neither'] = [{'key': i['key'], 'fixVersions': [v['name'] for v in i['fields']['fixVersions']], 'summary': i['fields']['summary']} for i in gap['issues']]
res['check'] = res['inScope'] == res['rules']['developersOnly']['keeps'] + res['rules']['releaseNotes']['keeps'] + len(res['neither'])
out = os.path.join(os.path.dirname(__file__), '..', '..', '..', '..', 'docs', 'submission', 'between-queues', 'raw', 'xwiki-open-neither.json')
json.dump(res, open(out, 'w', encoding='utf-8', newline='\n'), indent=1)
print(res['read'], res['inScope'], {k: v['keeps'] for k, v in res['rules'].items()}, [n['key'] for n in res['neither']], 'adds up:', res['check'])
