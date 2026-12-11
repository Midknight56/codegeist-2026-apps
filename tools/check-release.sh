#!/bin/bash
# Release check for the copies judges install. Usage: tools/check-release.sh [app ...]   (default: every app)
# Fails (exit 1) on: a self-test or debug web trigger in the manifest; a secret-looking string in the app's files;
# unsafe-eval in the manifest without a written reason (a file apps/<app>/UNSAFE-EVAL-REASON.md).
cd "$(dirname "$0")/.."
apps=("$@"); [ ${#apps[@]} -eq 0 ] && apps=($(ls apps))
fail=0
for a in "${apps[@]}"; do
  m=apps/$a/manifest.yml; [ -f "$m" ] || continue
  before=$fail; fail=0
  # only the web trigger keys themselves (4-space "- key:"), not the keys of a static response's outputs
  wt=$(awk '/^  webtrigger:/{w=1;next} /^  [a-z]/{w=0} w' "$m" | grep -E '^    - key:')
  if printf '%s\n' "$wt" | grep -i -E "key: .*(self|test|debug|probe|check)" >/dev/null; then
    echo "FAIL $a: a self-test web trigger is in the manifest: $(printf '%s\n' "$wt" | tr -s ' ' | tr '\n' ' ')"; fail=1; fi
  if grep -q "unsafe-eval" "$m" && [ ! -f "apps/$a/UNSAFE-EVAL-REASON.md" ]; then echo "FAIL $a: unsafe-eval with no written reason"; fail=1; fi
  hits=$(grep -r -l -I -E "ATATT[0-9A-Za-z_=-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY|SELFTEST_KEY *= *['\"][^'\"]{6,}" "apps/$a" --exclude-dir=node_modules --exclude-dir=build --exclude-dir=dist 2>/dev/null)
  [ -n "$hits" ] && { echo "FAIL $a: secret-looking text in: $hits"; fail=1; }
  [ $fail -eq 0 ] && echo "ok   $a"
  [ $before -eq 1 ] && fail=1
done
exit $fail
