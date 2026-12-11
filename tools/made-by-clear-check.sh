#!/bin/bash
# Made By on production, the CLEAR half: build 0.42 with the key (expect HTTP 200) and a work item with fix version 0.42 moving on the
# validated transition (expect HTTP 204). Needs build 0.42 at CLEAR. Prints no key and no address. Usage: tools/made-by-clear-check.sh [work folder]
SITE=midknight-dev.atlassian.net; PROJECT_ID=10022; H=$(dirname "$0")/live-rest-sp.sh; WORK=${1:-$(mktemp -d)}
. "$(dirname "$0")/env.sh"; made_by_key; api_login
api() { curl -sS -u "$EMAIL:$TOKEN" -H "Accept: application/json" -H "Content-Type: application/json" "$@"; }
URL=$(cd "$(dirname "$0")/../apps/made-by" && ../../tools/forge.sh webtrigger list -e production -s $SITE -p Jira 2>&1 | grep -o 'https://[^ │]*' | head -1)
node "$(dirname "$0")/../docs/evidence/made-by/make-build-json.mjs" "$WORK" 0.42 >/dev/null
echo "1. build 0.42 with the key: expect HTTP 200 and CLEAR"
curl -sS -o "$WORK/200.txt" -w "   HTTP %{http_code}\n" -X POST "$URL" -H "Authorization: Bearer $KEY" --data-binary @"$WORK/build.json"; sed 's/^/   body: /' "$WORK/200.txt"; echo
TYPE=$(api "https://$SITE/rest/api/3/project/MYS" | python -c "import sys,json; print([t['id'] for t in json.load(sys.stdin)['issueTypes'] if not t.get('subtask')][0])")
VID=$(api -X POST "https://$SITE/rest/api/3/version" -d "{\"name\":\"0.42\",\"projectId\":$PROJECT_ID}" | python -c "import sys,json; print(json.load(sys.stdin).get('id',''))")
A=$(api -X POST "https://$SITE/rest/api/3/issue" -d "{\"fields\":{\"project\":{\"key\":\"MYS\"},\"issuetype\":{\"id\":\"$TYPE\"},\"summary\":\"Validator check: fix version 0.42 (delete me)\",\"fixVersions\":[{\"name\":\"0.42\"}]}}" | python -c "import sys,json; d=json.load(sys.stdin); print(d.get('key') or d)")
echo "2. $A, fix version 0.42, transition Start Progress (id 11): expect HTTP 204 and In Progress"
api -X POST "https://$SITE/rest/api/3/issue/$A/transitions" -d '{"transition":{"id":"11"}}' -w '   HTTP %{http_code}\n' -o "$WORK/t.txt"; cat "$WORK/t.txt"
echo "   status after: $($H status $A)"
echo "3. clean up"; $H delete $A; api -X DELETE "https://$SITE/rest/api/3/version/$VID" -o /dev/null -w "   deleted version HTTP %{http_code}\n"
