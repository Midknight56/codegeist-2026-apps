#!/bin/bash
# Made By on production: the workflow validator on the MYS transition "Start Progress" (id 11), and the time the release notice takes.
# Needs the validator on that transition (screen step A7) and Lanternfall loaded at STOP for build 0.41. Prints no key. Usage: tools/made-by-validator-check.sh
SITE=midknight-dev.atlassian.net; PROJECT_ID=10022; H=$(dirname "$0")/live-rest-sp.sh
. "$(dirname "$0")/env.sh"; api_login
api() { curl -sS -u "$EMAIL:$TOKEN" -H "Accept: application/json" -H "Content-Type: application/json" "$@"; }
TYPE=$(api "https://$SITE/rest/api/3/project/MYS" | python -c "import sys,json; print([t['id'] for t in json.load(sys.stdin)['issueTypes'] if not t.get('subtask')][0])")
VID=$(api -X POST "https://$SITE/rest/api/3/version" -d "{\"name\":\"0.41\",\"projectId\":$PROJECT_ID}" | python -c "import sys,json; print(json.load(sys.stdin).get('id',''))")
echo "version 0.41 made: $VID"
mk() { api -X POST "https://$SITE/rest/api/3/issue" -d "{\"fields\":{\"project\":{\"key\":\"MYS\"},\"issuetype\":{\"id\":\"$TYPE\"},\"summary\":\"$1\"$2}}" | python -c "import sys,json; d=json.load(sys.stdin); print(d.get('key') or d)"; }
A=$(mk "Validator check: fix version 0.41 (delete me)" ',"fixVersions":[{"name":"0.41"}]'); B=$(mk "Validator check: no fix version (delete me)" "")
echo "work items: $A (fix version 0.41), $B (none)"
echo "1. $A, transition Start Progress (id 11): expect HTTP 400 and the STOP text"
api -X POST "https://$SITE/rest/api/3/issue/$A/transitions" -d '{"transition":{"id":"11"}}' -w '\n   HTTP %{http_code}\n'
echo "   status after: $($H status $A)"
echo "2. $B, no fix version, the same transition: expect HTTP 204 and In Progress"
api -X POST "https://$SITE/rest/api/3/issue/$B/transitions" -d '{"transition":{"id":"11"}}' -o /dev/null -w '   HTTP %{http_code}\n'
echo "   status after: $($H status $B)"
echo "3. release 0.41 and time the release notice (poll up to 150 s)"
T0=$(date +%s); api -X PUT "https://$SITE/rest/api/3/version/$VID" -d '{"released":true,"releaseDate":"'"$(date +%F)"'"}' -o /dev/null -w "   release call HTTP %{http_code}\n"
N=""; for i in $(seq 1 30); do sleep 5; N=$(api -G "https://$SITE/rest/api/3/search/jql" --data-urlencode 'jql=project = MYS AND summary ~ "went out while the gate said" AND created >= -15m' --data-urlencode fields=summary | python -c "import sys,json; print(','.join(i['key'] for i in json.load(sys.stdin).get('issues',[])))"); [ -n "$N" ] && break; done
echo "   work item: ${N:-none} after $(( $(date +%s) - T0 )) seconds"
echo "4. clean up"
for K in $A $B $(echo $N | tr ',' ' '); do $H delete $K; done
api -X DELETE "https://$SITE/rest/api/3/version/$VID" -o /dev/null -w "   deleted version HTTP %{http_code}\n"
