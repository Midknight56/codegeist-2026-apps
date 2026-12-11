#!/bin/bash
# Forge CLI 16.1.0 or later, set up as in tools/forge.sh (FORGE_NODE_DIR, FORGE_KEY_FILE; see tools/env.sh). The key is never printed.
. "$(dirname "$0")/env.sh"
forge_login
if [ -n "${FORGE_NODE_DIR:-}" ]; then
  export PATH="$FORGE_NODE_DIR/node-v24.24.0-win-x64:$PATH"; FORGE_BIN="$FORGE_NODE_DIR/forge-cli/node_modules/.bin/forge"
else
  FORGE_BIN=forge
fi
"$FORGE_BIN" "$@" 2>&1 | grep -v "out of date\|npm install -g" | sed -E 's/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/<email>/g'
exit ${PIPESTATUS[0]}
