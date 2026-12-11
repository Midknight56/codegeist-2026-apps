#!/bin/bash
# Small REST helper for the live runs on the real site, with the Forge account's API token. It never prints the token.
# Usage: tools/live-rest-sp.sh <command> [args]
#   make "<summary>"        make a work item in the test project and print its key
#   attach <key> <file>     attach a file to a work item
#   attachments <key>       list the names of the files on a work item
#   comments <key>          print the comments of a work item as plain text
#   status <key>            print the status of a work item
#   done <key>              move a work item to a Done status
#   delete <key>            delete a work item
# Site and project can be changed with SITE=... PROJECT=... (default: the production site and the company managed project MYS).
SITE=${SITE:-midknight-dev.atlassian.net}; PROJECT=${PROJECT:-MYS}
. "$(dirname "$0")/env.sh"; api_login
api() { curl -sS -u "$EMAIL:$TOKEN" -H "Accept: application/json" "$@"; }
J() { python -c "import sys,json; d=json.load(sys.stdin); $1"; }
cmd=$1; shift
case "$cmd" in
  make)
    TYPE=$(api "https://$SITE/rest/api/3/project/$PROJECT" | J "print([t['id'] for t in d['issueTypes'] if not t.get('subtask')][0])")
    api -X POST -H "Content-Type: application/json" "https://$SITE/rest/api/3/issue" -d "{\"fields\":{\"project\":{\"key\":\"$PROJECT\"},\"issuetype\":{\"id\":\"$TYPE\"},\"summary\":\"$1\"}}" | J "print(d.get('key') or d)" ;;
  attach) api -X POST -H "X-Atlassian-Token: no-check" -F "file=@$2" "https://$SITE/rest/api/3/issue/$1/attachments" | J "print(' '.join(a['filename'] for a in d) if isinstance(d,list) else d)" ;;
  attachments) api "https://$SITE/rest/api/3/issue/$1?fields=attachment" | J "print(', '.join(a['filename']+' ('+str(a['size'])+' bytes)' for a in d['fields']['attachment']) or 'none')" ;;
  comments) api "https://$SITE/rest/api/3/issue/$1/comment" | J "
def t(n): return n.get('text','') if n.get('type')=='text' else ''.join(t(c) for c in n.get('content',[]))
cs=d.get('comments',[]); print('\n'.join(t(c['body']) for c in cs) if cs else 'no comments')" ;;
  status) api "https://$SITE/rest/api/3/issue/$1?fields=status" | J "print(d['fields']['status']['name'])" ;;
  done)
    TID=$(api "https://$SITE/rest/api/3/issue/$1/transitions" | J "print(([t['id'] for t in d['transitions'] if t['to']['statusCategory']['key']=='done'] or [''])[0])")
    [ -n "$TID" ] || { echo "no Done transition from the current status"; exit 1; }
    api -X POST -H "Content-Type: application/json" "https://$SITE/rest/api/3/issue/$1/transitions" -d "{\"transition\":{\"id\":\"$TID\"}}" -o /dev/null -w "transition HTTP %{http_code}\n" ;;
  delete) api -X DELETE "https://$SITE/rest/api/3/issue/$1" -o /dev/null -w "delete $1 HTTP %{http_code}\n" ;;
  *) sed -n 2,13p "$0"; exit 1 ;;
esac
