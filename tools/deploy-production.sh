#!/bin/bash
# Production deploy for the copy judges install. Usage: tools/deploy-production.sh <app> [--dry-run]
# 1. Copies apps/<app>/manifest.yml aside. 2. Removes every web trigger whose key holds self, test, debug, probe or
# check, and its function entry. 3. Builds the app fresh (npm run build, build:server where present). 4. Runs tools/check-release.sh on the app; stops on a failure. 5. Deploys to production
# (unless --dry-run). 6. Always puts the original manifest back.
set -u
app=$1; dry=${2:-}
root="$(cd "$(dirname "$0")/.." && pwd)"; . "$root/tools/env.sh"; m="$root/apps/$app/manifest.yml"
[ -f "$m" ] || { echo "no manifest: $m"; exit 2; }
cp "$m" "$m.dev-copy"
trap 'mv -f "$m.dev-copy" "$m"; echo "manifest restored"' EXIT
"$PYTHON" - "$m" <<'PY'
import sys, re, io
p = sys.argv[1]; lines = io.open(p, encoding='utf-8').read().split('\n')
pat = re.compile(r'(self|test|debug|probe|check)', re.I)
out, i, removed_fns = [], 0, set()
section = None
while i < len(lines):
    l = lines[i]
    top = re.match(r'^  ([A-Za-z:]+):\s*$', l)
    if top: section = top.group(1)
    item = re.match(r'^    - key: *(\S+)', l)
    if section == 'webtrigger' and item and pat.search(item.group(1)):
        j = i + 1
        while j < len(lines) and re.match(r'^      ', lines[j]):
            f = re.match(r'^      function: *(\S+)', lines[j])
            if f: removed_fns.add(f.group(1))
            j += 1
        print('removed web trigger', item.group(1)); i = j; continue
    out.append(l); i += 1
# drop the functions only those triggers used
text = '\n'.join(out); out2, lines2, i = [], text.split('\n'), 0
section = None
while i < len(lines2):
    l = lines2[i]
    top = re.match(r'^  ([A-Za-z:]+):\s*$', l)
    if top: section = top.group(1)
    item = re.match(r'^    - key: *(\S+)', l)
    if section == 'function' and item and item.group(1) in removed_fns and text.count(item.group(1)) <= 1:
        j = i + 1
        while j < len(lines2) and re.match(r'^      ', lines2[j]): j += 1
        print('removed function', item.group(1)); i = j; continue
    out2.append(l); i += 1
# an empty webtrigger section is removed
final = re.sub(r'\n  webtrigger:\s*\n(?=  [A-Za-z])', '\n', '\n'.join(out2))
io.open(p, 'w', encoding='utf-8').write(final)
PY
# Build fresh from the code on disk, so an old build never reaches judges.
for script in build build:server; do
  if grep -q "\"$script\"" "$root/apps/$app/package.json" 2>/dev/null; then
    echo "running npm run $script"
    (cd "$root/apps/$app" && npm run "$script" >/dev/null 2>&1) || { echo "npm run $script failed: not deploying"; exit 1; }
  fi
done
bash "$root/tools/check-release.sh" "$app" || { echo "release check failed: not deploying"; exit 1; }
if [ "$dry" = "--dry-run" ]; then echo "dry run: would deploy $app to production"; exit 0; fi
# Extra deploy flags (for example a scope change: FORGE_DEPLOY_ARGS="--approve MAJOR_VERSION_RULE")
cd "$root/apps/$app" && bash "$root/tools/forge.sh" deploy --non-interactive -e production ${FORGE_DEPLOY_ARGS:-}
