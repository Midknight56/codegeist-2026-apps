# Made By: the last test run

Run on 2026-12-10 by `node tools/test-run-sp.mjs made-by`, which writes this file only when everything passes.

| What | Result |
| --- | --- |
| Tests (`npx vitest run made-by`) | 405 of 405 passed, in 57 files |
| Browser walks (real screens and server code, the site's answers stood in) | 14 of 14 passed |

## What the walks run, and what they stand in

Real in a walk: the screens, in a headless browser; the server code of the app; the rules engine.

Stood in: the site. Its storage is kept in memory, its answers (projects, work items, attached files, people, pages and the work graph) are written in the walk, and the bridge between screen and server is a local function. No chat model runs: a walk calls an action as the agent would. So a walk proves what the app does with an answer, not that a real site gives that answer.

## Runs on a real Jira site

Seen on a real site, 9 December 2026, in a Rovo chat: the agent proposed that a file was edited with AI, and the proposal waited on the Assets screen for a person to accept it (`stills/03-agent-proposes-live.png`).
Seen on a real site, 9 December 2026, called from the shell with curl and the Jira REST API, no browser (`LIVE-RUN.txt`): the build step (HTTP 409 and the STOP text with the key, 401 without it or with a wrong one, 400 for a body that is not JSON, HTTP 200 and CLEAR for build 0.42); the Jira workflow validator (a work item whose Fix version is 0.41 stays in To Do and Jira answers HTTP 400 with the STOP text, a work item with no Fix version or with 0.42 moves, HTTP 204); the release notice (releasing version 0.41 made the work item "Release 0.41 went out while the gate said STOP", written by the app). The CLEAR half needed "Add all 7" and "Mark the roll as checked" pressed on screen by the site admin; `LIVE-RUN.txt` says why that site needed the second press and a sample loaded today does not.
Seen on a real site, 9 December 2026 (midknight-dev), in a Rovo chat: asked to write that no generative AI was used, the agent showed a confirm card for "Save a statement", a person confirmed, and the app refused and kept the try on "Outputs" (`stills/agent-refuses-live.png`). The gate at CLEAR for build 0.42 on the same site is `stills/clear-0.42-live.png`.
Seen on a real site, 9 December 2026 (midknight-dev): "Read the work" on project MYS read 9 work items and put 1 person on the roll with 2 days of work (`stills/roll-from-a-jira-project-live.png`, the name hidden). MYS is a project Made By did not make; its history comes from our own earlier checks.
Not on a real site: the Marketplace install. `BUILD-STEP.txt` is the earlier run on the maker's computer.

## The walks

* `apps/made-by/test/advanced-fold-and-next-step.e2e.mjs`: passed
* `apps/made-by/test/assets-origin-list.e2e.mjs`: passed
* `apps/made-by/test/build-diff-panel.e2e.mjs`: passed
* `apps/made-by/test/credit-rules-folded.e2e.mjs`: passed
* `apps/made-by/test/judges.e2e.mjs`: passed
* `apps/made-by/test/listing.e2e.mjs`: passed
* `apps/made-by/test/many-origins-and-roll-keys.e2e.mjs`: passed
* `apps/made-by/test/new-project-and-sound-marks.e2e.mjs`: passed
* `apps/made-by/test/origin-chips-and-build-list.e2e.mjs`: passed
* `apps/made-by/test/own-game-naming.e2e.mjs`: passed
* `apps/made-by/test/read-work-from-the-gate.e2e.mjs`: passed
* `apps/made-by/test/reasons-lead-to-fixes.e2e.mjs`: passed
* `apps/made-by/test/roll-lead-label.e2e.mjs`: passed
* `apps/made-by/test/unrecorded-file-stops-clear.e2e.mjs`: passed

## The test files

Together they add up to 405 tests in 57 files: the app's own and its rules engine's.

* `apps/made-by/test/contrast.test.ts`: 6
* `apps/made-by/test/fair-use.test.ts`: 8
* `apps/made-by/test/graph.test.ts`: 7
* `apps/made-by/test/intake.test.ts`: 6
* `apps/made-by/test/listing-manifest.test.ts`: 1
* `apps/made-by/test/one-next-action-on-the-gate.test.ts`: 8
* `apps/made-by/test/privacy.test.ts`: 1
* `apps/made-by/test/read-work-on-the-gate.test.ts`: 3
* `apps/made-by/test/refused-text-words.test.ts`: 1
* `apps/made-by/test/release-item.test.ts`: 7
* `apps/made-by/test/released.test.ts`: 4
* `apps/made-by/test/saveorder.test.ts`: 1
* `apps/made-by/test/scopes.test.ts`: 1
* `apps/made-by/test/server-game-pages-and-tool-writes.test.ts`: 4
* `apps/made-by/test/server-new-record-and-saves.test.ts`: 5
* `apps/made-by/test/server-reading-work-and-releases.test.ts`: 4
* `apps/made-by/test/server-roles-and-build-tool.test.ts`: 4
* `apps/made-by/test/server-several-games-and-big-records.test.ts`: 11
* `apps/made-by/test/suggest-origins-action.test.ts`: 2
* `apps/made-by/test/workflow-validator.test.ts`: 5
* `engines/made-by/test/access.test.ts`: 8
* `engines/made-by/test/actions.test.ts`: 23
* `engines/made-by/test/build-diff.test.ts`: 4
* `engines/made-by/test/buildlist.test.ts`: 5
* `engines/made-by/test/checks.test.ts`: 8
* `engines/made-by/test/credits.test.ts`: 29
* `engines/made-by/test/edit.test.ts`: 10
* `engines/made-by/test/forget.test.ts`: 4
* `engines/made-by/test/gate.test.ts`: 13
* `engines/made-by/test/late-clock.test.ts`: 6
* `engines/made-by/test/moved.test.ts`: 4
* `engines/made-by/test/origin-list.test.ts`: 5
* `engines/made-by/test/own-texts-pass-the-check.test.ts`: 2
* `engines/made-by/test/own.test.ts`: 10
* `engines/made-by/test/plain.test.ts`: 1
* `engines/made-by/test/presentation.test.ts`: 6
* `engines/made-by/test/privacy.test.ts`: 17
* `engines/made-by/test/readreport.test.ts`: 4
* `engines/made-by/test/review.test.ts`: 28
* `engines/made-by/test/review12.test.ts`: 3
* `engines/made-by/test/review9.test.ts`: 12
* `engines/made-by/test/reworded-no-ai-held-out.test.ts`: 2
* `engines/made-by/test/reworded-no-ai.test.ts`: 4
* `engines/made-by/test/round10.test.ts`: 4
* `engines/made-by/test/round2.test.ts`: 9
* `engines/made-by/test/round3.test.ts`: 5
* `engines/made-by/test/round4.test.ts`: 7
* `engines/made-by/test/round5.test.ts`: 6
* `engines/made-by/test/round6.test.ts`: 12
* `engines/made-by/test/round7.test.ts`: 7
* `engines/made-by/test/sample.test.ts`: 11
* `engines/made-by/test/statements.test.ts`: 17
* `engines/made-by/test/suggest-origins.test.ts`: 8
* `engines/made-by/test/transition-gate.test.ts`: 6
* `engines/made-by/test/unknown-origin-headline.test.ts`: 7
* `engines/made-by/test/unrecorded-folders.test.ts`: 3
* `engines/made-by/test/xmp.test.ts`: 6
