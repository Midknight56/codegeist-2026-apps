#!/usr/bin/env bash
# The stills made from the picture copy (vite build --mode mock), headless: no window, no sound. Run from the repo root.
#   bash apps/out-for-delivery/scripts/mock-stills.sh <scratch folder>
# Stills 00, 13, 15 and 19 are captures of Jira itself and 18 is drawn by silent-chart.mjs; they are not made here.
set -euo pipefail
S="${1:?scratch folder}"; D=docs/submission/out-for-delivery/stills; T=apps/out-for-delivery/scripts
(cd apps/out-for-delivery/static/ui && npx vite build --mode mock --outDir build-mock >/dev/null 2>&1)
rm -rf "$S"; mkdir -p "$S"
SHOT_W=820 SHOT_H=880 SHOT_DSF=2.2 SHOT_FULL=0 node $T/shot.mjs "$S/a" "" "tracking" >/dev/null
cp "$S/a/page.png" $D/01-first-screen-live-examples.png; cp "$S/a/page-tracking.png" $D/03-tracked-work-items.png
SHOT_W=1150 SHOT_H=500 SHOT_DSF=1.6 SHOT_FULL=0 node $T/shot.mjs "$S/b" "track=https%3A%2F%2Fgithub.com%2Fvitejs%2Fvite%2Fpull%2F24322" >/dev/null
cp "$S"/b/page-track-*.png $D/02-a-fix-merged-and-not-released.png
SHOT_W=440 SHOT_DSF=3 node $T/shot.mjs "$S/c" "panel=OFDS-1" "panel=OFDS-3" "panel=OFDS-4" "panel=OFDS-3&nofield" "gadget" "gadget&fresh" >/dev/null
cp "$S/c/page-panel-OFDS-1.png" $D/04-panel-the-fix-arrived.png; cp "$S/c/page-panel-OFDS-3.png" $D/05-panel-waiting-for-a-release.png
cp "$S/c/page-panel-OFDS-4.png" $D/06-panel-not-fixed-yet.png; cp "$S/c/page-panel-OFDS-3-nofield.png" $D/12-the-panel-asks-an-admin-to-add-the-field.png
cp "$S/c/page-gadget.png" $D/07-gadget-fixes-arrived.png; cp "$S/c/page-gadget-fresh.png" $D/16-the-gadget-on-a-fresh-install.png
SHOT_W=1150 SHOT_H=900 SHOT_DSF=1.6 SHOT_FULL=0 node $T/shot.mjs "$S/d" "settings&fieldkey=MOBL" "help" >/dev/null
cp "$S/d/page-settings-fieldkey-MOBL.png" $D/08-settings-the-field-on-a-project-in-one-click.png; cp "$S/d/page-help.png" $D/09-help.png
SHOT_DSF=1.6 node $T/shot.mjs "$S/e" "dark&tracking" >/dev/null; cp "$S/e/page-dark-tracking.png" $D/10-dark-theme.png
SHOT_W=1150 SHOT_H=489 SHOT_DSF=1.6 SHOT_FULL=0 node $T/shot.mjs "$S/f" "presentation" >/dev/null; cp "$S/f/page-presentation.png" $D/11-presentation-view.png
node $T/cards-still.mjs $D/14-advice-from-the-project-history.png "" 2 3 820 2 >/dev/null
SHOT_W=1050 SHOT_H=600 SHOT_DSF=1.6 SHOT_FULL=1 node $T/shot.mjs "$S/g" "compare" >/dev/null; cp "$S/g/page-compare.png" $D/17-what-the-issue-says-and-what-the-app-proves.png
HEAD=1 node $T/cards-still.mjs $D/20-the-gadget-on-a-busy-site-13-saved-reads.png "gadget&busy" 0 0 420 2 >/dev/null
HEAD=1 node $T/cards-still.mjs $D/21-the-gadget-at-300-pixels-wide.png "gadget&busy" 9 9 300 2 >/dev/null
SHOT_W=440 SHOT_DSF=3 node $T/shot.mjs "$S/h" "panel=OFDS-3&refused" "panel=OFDS-1&failedread" >/dev/null
cp "$S/h/page-panel-OFDS-3-refused.png" $D/22-a-wrong-number-is-refused.png; cp "$S/h/page-panel-OFDS-1-failedread.png" $D/23-a-failed-read-keeps-the-last-good-read.png
SHOT_FULL=0 SHOT_H=500 node $T/shot.mjs "$S/h" "firstfix" >/dev/null
cp "$S/h/page-firstfix.png" $D/25-after-track-your-first-fix.png
echo "mock stills made"
