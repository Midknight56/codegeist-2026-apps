"""Days a request waits for the reporter to send what was asked, measured on MongoDB's public Jira (SERVER and other projects), no sign in.
A chase is one stay in the status "Waiting For User Input" or "Waiting for Reporter". We read each stay from the change history: the day it was
entered and the day it was left. Nothing here names a person or a work item.
Run: python packages/engines/in-good-order/bench/chase-days.py <out.json>"""
import json, statistics, sys, time, urllib.parse, urllib.request
from datetime import datetime

SITE = 'https://jira.mongodb.org/rest/api/2/search'
STATES = {'waiting for user input', 'waiting for reporter'}
FROM, TO = '2024-12-16', '2025-12-15'
JQL = f'status changed to "Waiting For User Input" during ("{FROM}","{TO}") OR status changed to "Waiting for Reporter" during ("{FROM}","{TO}")'

def get(start):
    q = urllib.parse.urlencode({'jql': JQL, 'startAt': start, 'maxResults': 100, 'fields': 'created,resolutiondate', 'expand': 'changelog'})
    req = urllib.request.Request(SITE + '?' + q, headers={'User-Agent': 'work-ledger-bench'})
    return json.load(urllib.request.urlopen(req, timeout=120))

def day(s): return datetime.strptime(s[:19], '%Y-%m-%dT%H:%M:%S')

stays, issues, start, total = [], 0, 0, None
while total is None or start < total:
    page = get(start); total = page['total']
    for x in page['issues']:
        issues += 1
        enter = None
        hist = sorted(x['changelog']['histories'], key=lambda h: h['created'])
        for h in hist:
            for it in h['items']:
                if it['field'] != 'status': continue
                if (it.get('toString') or '').lower() in STATES and enter is None: enter = day(h['created'])
                elif (it.get('fromString') or '').lower() in STATES and enter is not None:
                    stays.append((day(h['created']) - enter).total_seconds() / 86400); enter = None
    start += 100; time.sleep(1)
stays = [s for s in stays if s >= 0]
res = {'source': 'jira.mongodb.org public Jira', 'from': FROM, 'to': TO, 'issues': issues, 'stays': len(stays),
       'medianDays': round(statistics.median(stays), 1), 'meanDays': round(statistics.mean(stays), 1),
       'p75Days': round(sorted(stays)[int(len(stays) * 0.75)], 1), 'under1Day': sum(1 for s in stays if s < 1)}
print(json.dumps(res, indent=1))
if len(sys.argv) > 1: open(sys.argv[1], 'w').write(json.dumps(res, indent=1))
