#!/bin/bash
# Made By on the production site: the build step web trigger and the release notice, called from the shell.
# Needs, on the Made By settings page: the build address ON, the key in MADE_BY_KEY or MADE_BY_KEY_FILE (see tools/env.sh),
# the game Lanternfall loaded, and "Open one work item when a release goes out" ticked. Never prints a key. Usage: tools/made-by-live-check.sh [work folder]
set -u
SITE=midknight-dev.atlassian.net
PROJECT_ID=10022      # MYS, a company managed project of the site; the test version and work item are deleted at the end
WORK=${1:-$(mktemp -d)}
cd "$(dirname "$0")/.." || exit 1
. tools/env.sh; made_by_key; api_login
[ -n "$KEY" ] || { echo "no MADE_BY_KEY line in the key file"; exit 1; }

echo "1. the address"
URL=$(cd apps/made-by && ../../tools/forge.sh webtrigger list -e production -s $SITE -p Jira 2>&1 | grep -o 'https://[^ │]*' | head -1)
[ -n "$URL" ] || { echo "no web trigger address on production: the build address is still off"; exit 1; }
echo "   found (address not printed)"

echo "2. build 0.41 with the key: expect HTTP 409 and 'STOP. Open the gate in Made By for the reasons.'"
node docs/evidence/made-by/make-build-json.mjs "$WORK" 0.41 >/dev/null || exit 1
curl -sS -o "$WORK/409.txt" -w "   HTTP %{http_code}\n" -X POST "$URL" -H "Authorization: Bearer $KEY" --data-binary @"$WORK/build.json"; sed 's/^/   body: /' "$WORK/409.txt"

echo "3. no key: expect HTTP 401 and 'Refused.'"
curl -sS -o "$WORK/401.txt" -w "   HTTP %{http_code}\n" -X POST "$URL" --data-binary @"$WORK/build.json"; sed 's/^/   body: /' "$WORK/401.txt"

echo "4. a wrong key: expect HTTP 401"
curl -sS -o /dev/null -w "   HTTP %{http_code}\n" -X POST "$URL" -H "Authorization: Bearer not-the-key" --data-binary @"$WORK/build.json"

echo "5. a body that is not JSON: expect HTTP 400"
curl -sS -o /dev/null -w "   HTTP %{http_code}\n" -X POST "$URL" -H "Authorization: Bearer $KEY" --data-binary 'not json'

echo "6. build 0.42: expect HTTP 200 and CLEAR (only after the 7 people are added on The roll; otherwise 409)"
node docs/evidence/made-by/make-build-json.mjs "$WORK" 0.42 >/dev/null && curl -sS -o "$WORK/200.txt" -w "   HTTP %{http_code}\n" -X POST "$URL" -H "Authorization: Bearer $KEY" --data-binary @"$WORK/build.json"; sed 's/^/   body: /' "$WORK/200.txt"

echo "7. the release notice: release a version named 0.41 in project MYS"
api() { curl -sS -u "$EMAIL:$TOKEN" -H "Accept: application/json" -H "Content-Type: application/json" "$@"; }
VID=$(api -X POST "https://$SITE/rest/api/3/version" -d "{\"name\":\"0.41\",\"projectId\":$PROJECT_ID,\"released\":false}" | python -c "import sys,json; print(json.load(sys.stdin).get('id',''))")
[ -n "$VID" ] || { echo "   could not make the version"; exit 1; }
api -X PUT "https://$SITE/rest/api/3/version/$VID" -d '{"released":true,"releaseDate":"'"$(date +%F)"'"}' -o /dev/null -w "   release call HTTP %{http_code}\n"
sleep 20
ISSUE=$(api -G "https://$SITE/rest/api/3/search/jql" --data-urlencode 'jql=project = MYS AND summary ~ "went out while the gate said" AND created >= -10m' --data-urlencode 'fields=summary' | python -c "import sys,json; d=json.load(sys.stdin); print(','.join(i['key']+': '+i['fields']['summary'] for i in d.get('issues',[])))")
echo "   expect a work item 'Release 0.41 went out while the gate said STOP'. Found: ${ISSUE:-none}"
echo "   forge logs (errors only):"; (cd apps/made-by && ../../tools/forge.sh logs -e production --since 10m 2>&1 | grep -i "error" | head -5 || true)

echo "8. clean up: the test version and any work item it made"
for K in $(echo "$ISSUE" | tr ',' '\n' | sed 's/:.*//'); do api -X DELETE "https://$SITE/rest/api/3/issue/$K" -o /dev/null -w "   deleted $K HTTP %{http_code}\n"; done
api -X DELETE "https://$SITE/rest/api/3/version/$VID" -o /dev/null -w "   deleted version HTTP %{http_code}\n"
echo "outputs kept in $WORK (no key inside)"
