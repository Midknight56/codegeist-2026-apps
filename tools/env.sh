#!/bin/bash
# Shared set up for the shell tools. Source it: . "$(dirname "$0")/env.sh"
# Machine paths are never written in the repository. Each one is an environment variable. To keep them in one
# place, put the exports in "$HOME/.config/codegeist-2026/paths.sh" (or the file named by CG_PATHS); it is read here.
#   FORGE_NODE_DIR    optional: a folder holding node-v24.24.0-win-x64 and forge-cli; without it, forge on PATH runs
#   FORGE_KEY_FILE    optional: a file with FORGE_EMAIL=... and FORGE_API_TOKEN=... lines; or export those two directly
#   MADE_BY_KEY_FILE  for the Made By live checks: a file with a MADE_BY_KEY=... line; or export MADE_BY_KEY
#   PYTHON            optional: the python to run (default python)
#   FF                optional: the ffmpeg to run (default ffmpeg)
#   NPM_PEOPLE_FILE   for tools/npm-people-hashes.py: the local list of personal npm accounts (never in the repository)
CG_PATHS="${CG_PATHS:-$HOME/.config/codegeist-2026/paths.sh}"
[ -f "$CG_PATHS" ] && . "$CG_PATHS"
PYTHON="${PYTHON:-python}"
FF="${FF:-ffmpeg}"

# need NAME "what it is": stop with a clear message when an environment variable is not set
need() {
  if [ -z "${!1:-}" ]; then
    echo "Set $1: $2 (export it, or put it in $CG_PATHS)" >&2
    exit 2
  fi
}

# keyval FILE NAME: the value of a NAME=value line in FILE
keyval() { grep -m1 "^$2=" "$1" | cut -d= -f2- | tr -d '\r'; }

# forge_login: FORGE_EMAIL and FORGE_API_TOKEN from the environment or from FORGE_KEY_FILE
forge_login() {
  if [ -z "${FORGE_API_TOKEN:-}" ] && [ -n "${FORGE_KEY_FILE:-}" ]; then
    [ -f "$FORGE_KEY_FILE" ] || { echo "FORGE_KEY_FILE does not exist: $FORGE_KEY_FILE" >&2; exit 2; }
    FORGE_EMAIL=$(keyval "$FORGE_KEY_FILE" FORGE_EMAIL)
    FORGE_API_TOKEN=$(keyval "$FORGE_KEY_FILE" FORGE_API_TOKEN)
  fi
  export FORGE_EMAIL FORGE_API_TOKEN
}

# api_login: like forge_login, but the REST calls need both values
api_login() {
  forge_login
  need FORGE_EMAIL "the Atlassian account email for the REST calls"
  need FORGE_API_TOKEN "an Atlassian API token for that account"
  EMAIL=$FORGE_EMAIL; TOKEN=$FORGE_API_TOKEN
}

# made_by_key: MADE_BY_KEY from the environment or from MADE_BY_KEY_FILE
made_by_key() {
  if [ -z "${MADE_BY_KEY:-}" ]; then
    need MADE_BY_KEY_FILE "a file with a MADE_BY_KEY=<key> line, the key from the Made By settings page"
    MADE_BY_KEY=$(keyval "$MADE_BY_KEY_FILE" MADE_BY_KEY)
  fi
  KEY=$MADE_BY_KEY
}
