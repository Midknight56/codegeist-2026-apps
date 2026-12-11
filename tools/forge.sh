#!/bin/bash
# Runs the Forge tool signed in as the project's Atlassian account, without printing the key.
# Usage: tools/forge.sh <forge args>      e.g. tools/forge.sh deploy --non-interactive -e development
# Never echo FORGE_API_TOKEN. Email addresses in the output are masked.
# It runs Forge CLI 16.1.0 or later: CLI 14.2.0 refuses the app.rovo block that Rovo apps need from 5 Jan 2027.
# FORGE_NODE_DIR (see tools/env.sh) points at a portable Node 24 with its own forge; without it, forge on PATH runs.
# The key comes from FORGE_EMAIL and FORGE_API_TOKEN, or FORGE_KEY_FILE; without them, forge uses its own login.
. "$(dirname "$0")/env.sh"
forge_login
if [ -n "${FORGE_NODE_DIR:-}" ]; then
  export PATH="$FORGE_NODE_DIR/node-v24.24.0-win-x64:$PATH"; FORGE_BIN="$FORGE_NODE_DIR/forge-cli/node_modules/.bin/forge"
else
  FORGE_BIN=forge
fi
"$FORGE_BIN" "$@" 2>&1 | grep -v "out of date\|npm install -g" | sed -E 's/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/<email>/g'
exit ${PIPESTATUS[0]}
