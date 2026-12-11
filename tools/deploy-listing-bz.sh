#!/bin/bash
# Deploys the Marketplace listing copy of an app to PRODUCTION: the same code. Its manifest is made by tools/listing-manifest-bz.mjs
# (the copy's app id; for My Year also no Confluence scope and no wiki words).
# It builds with VITE_LISTING=1. The manifest, the skills and the judges' build are put back afterwards.
# Usage: bash tools/deploy-listing-bz.sh [--dry-run] <app> [<app> ...]      (--dry-run builds and checks, deploys nothing)
set -u
cd "$(dirname "$0")/.." || exit 2
dry=""
[ "${1:-}" = "--dry-run" ] && { dry=--dry-run; shift; }
[ $# -gt 0 ] || { echo "name at least one app"; exit 2; }
for app in "$@"; do
  (
    dir="apps/${app:?}"
    git diff --quiet -- "$dir/manifest.yml" "$dir/skills" || { echo "$app: the manifest or a skill has changes that are not committed; stopping"; exit 2; }
    # Put everything back whatever happens: the manifest, the skills, and the judges' own build on disk.
    trap 'git checkout -q -- "$dir/manifest.yml" "$dir/skills"; unset VITE_LISTING; (cd "$dir" && npm run build >/dev/null 2>&1) && echo "$app: manifest and judges build put back" || echo "$app: WARNING, rebuild before any other deploy"' EXIT
    # The build flag of the listing copy (My Year uses it to leave the wiki out).
    export VITE_LISTING=1
    node tools/listing-manifest-bz.mjs "$app" || exit 2
    (cd "$dir" && npm run build >/dev/null 2>&1) || { echo "$app: build failed"; exit 1; }
    echo "$app: deploying listing copy $(grep -m1 -oE "app/[0-9a-f-]+" "$dir/manifest.yml")"
    bash tools/deploy-production.sh "$app" $dry
    echo "$app: deploy exit code $?"
  )
done
