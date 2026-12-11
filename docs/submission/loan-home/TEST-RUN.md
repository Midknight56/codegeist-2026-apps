# Loan Home: the last test run

Run on 2026-12-10 by `node tools/test-run-sp.mjs loan-home`, which writes this file only when everything passes.

| What | Result |
| --- | --- |
| Tests (`npx vitest run loan-home`) | 397 of 397 passed, in 50 files |
| Browser walks (real screens and server code, the site's answers stood in) | 17 of 17 passed |

## What the walks run, and what they stand in

Real in a walk: the screens, in a headless browser; the server code of the app; the rules engine.

Stood in: the site. Its storage is kept in memory, its answers (projects, work items, attached files, people, pages and the work graph) are written in the walk, and the bridge between screen and server is a local function. No chat model runs: a walk calls an action as the agent would. So a walk proves what the app does with an answer, not that a real site gives that answer.

## Runs on a real Jira site

Seen on a real site, 9 December 2026, in a Rovo chat: the agent declined by itself to claim no new damage; asked to call the action anyway, it showed its confirm card, and the action answered "Not saved. The text says there is no new damage, but new or changed marks are on record." (`stills/04-agent-refuses-on-a-real-site.png`).
Seen on a real site, 9 December 2026 (midknight-dev): closing refused with "5 marks are not accounted for" (`stills/close-refused-live.png`); after the marks were decided and the app opened a follow up work item in project MYS, closing refused with "Work item MYS-18 is not done (To Do)" (`stills/closing-waits-live.png`); after that work item was moved to Done, the loan closed and was locked (`stills/closing-done-live.png`). In an earlier run the return packet was attached to a work item as an HTML file (`stills/packet-attach-live.png`).
Seen on the same site: the board with "Where the damage happened", 2 marks while the borrower had it and 1 on the way back (`stills/board-live.png`), and "When did it appear?" for the scratch on HM-003 (`stills/journey-strip-live.png`).
The box "Closing waits until every follow up work item is done" is on when the loan is loaded on a new site. Settings a person saved before are never overwritten: on the site used for these pictures it was off and was ticked in Settings.
Not on a real site: the paper upload. The file box takes a file from the disk, and the browser tool used for the run could not choose one. Its walk stands in the site.

## The walks

* `apps/loan-home/test/board-fill-and-when-did-it-appear.e2e.mjs`: passed
* `apps/loan-home/test/conservator-line-and-closed-loan.e2e.mjs`: passed
* `apps/loan-home/test/decide-all-open.e2e.mjs`: passed
* `apps/loan-home/test/first-button-and-next-step.e2e.mjs`: passed
* `apps/loan-home/test/harbour-painting-photos-and-currency.e2e.mjs`: passed
* `apps/loan-home/test/journey-strip.e2e.mjs`: passed
* `apps/loan-home/test/judges.e2e.mjs`: passed
* `apps/loan-home/test/keyboard-decisions.e2e.mjs`: passed
* `apps/loan-home/test/listing.e2e.mjs`: passed
* `apps/loan-home/test/loan-file-folded.e2e.mjs`: passed
* `apps/loan-home/test/new-view-photo-and-packet-note.e2e.mjs`: passed
* `apps/loan-home/test/second-view-and-conservator-answer.e2e.mjs`: passed
* `apps/loan-home/test/slider-labels-and-quiet-fold.e2e.mjs`: passed
* `apps/loan-home/test/start-buttons-packet-download-and-courier.e2e.mjs`: passed
* `apps/loan-home/test/tick-all-as-before.e2e.mjs`: passed
* `apps/loan-home/test/upload.e2e.mjs`: passed
* `apps/loan-home/test/where-damage-happened-and-work-item-box.e2e.mjs`: passed

## The test files

Together they add up to 397 tests in 50 files: the app's own and its rules engine's.

* `apps/loan-home/test/fair-use-every-entry.test.ts`: 9
* `apps/loan-home/test/graph.test.ts`: 7
* `apps/loan-home/test/listing-manifest.test.ts`: 1
* `apps/loan-home/test/privacy.test.ts`: 6
* `apps/loan-home/test/recheck.test.ts`: 5
* `apps/loan-home/test/saveorder.test.ts`: 1
* `apps/loan-home/test/scopes.test.ts`: 1
* `apps/loan-home/test/server-closed-loan-and-actions.test.ts`: 3
* `apps/loan-home/test/server-closed-loan-and-photo.test.ts`: 7
* `apps/loan-home/test/server-follow-up-deleted.test.ts`: 1
* `apps/loan-home/test/server-loans-gates-and-follow-ups.test.ts`: 11
* `apps/loan-home/test/server-looks-by-account.test.ts`: 4
* `apps/loan-home/test/server-many-loans-and-marks-checked.test.ts`: 4
* `apps/loan-home/test/server-monthly-limit-and-gates.test.ts`: 9
* `apps/loan-home/test/server-monthly-use-and-long-loan.test.ts`: 7
* `apps/loan-home/test/theme.test.ts`: 26
* `engines/loan-home/test/access.test.ts`: 8
* `engines/loan-home/test/actions.test.ts`: 19
* `engines/loan-home/test/checks.test.ts`: 8
* `engines/loan-home/test/damage-stretches-and-work-item-mark.test.ts`: 4
* `engines/loan-home/test/dates.test.ts`: 4
* `engines/loan-home/test/first-button-and-closing-waits.test.ts`: 7
* `engines/loan-home/test/forget.test.ts`: 4
* `engines/loan-home/test/gates-views-and-list-import.test.ts`: 12
* `engines/loan-home/test/gates.test.ts`: 25
* `engines/loan-home/test/lines-on-screen.test.ts`: 3
* `engines/loan-home/test/loaded-loan-and-gate-reasons.test.ts`: 5
* `engines/loan-home/test/loans-objects-and-drawings.test.ts`: 17
* `engines/loan-home/test/look-date-fits.test.ts`: 4
* `engines/loan-home/test/looks-by-account.test.ts`: 3
* `engines/loan-home/test/looks-too-close.test.ts`: 7
* `engines/loan-home/test/marks.test.ts`: 9
* `engines/loan-home/test/newloan.test.ts`: 7
* `engines/loan-home/test/open-marks-and-agent-limits.test.ts`: 7
* `engines/loan-home/test/open-marks-by-object.test.ts`: 12
* `engines/loan-home/test/ownwalk.test.ts`: 3
* `engines/loan-home/test/packet-results-and-closed-account.test.ts`: 6
* `engines/loan-home/test/papers.test.ts`: 3
* `engines/loan-home/test/photo.test.ts`: 8
* `engines/loan-home/test/plain.test.ts`: 1
* `engines/loan-home/test/real-catalogue.test.ts`: 6
* `engines/loan-home/test/returncheck.test.ts`: 14
* `engines/loan-home/test/sample.test.ts`: 8
* `engines/loan-home/test/security.test.ts`: 4
* `engines/loan-home/test/summaries-gates-and-decisions.test.ts`: 27
* `engines/loan-home/test/summary-against-object-and-line-up.test.ts`: 9
* `engines/loan-home/test/summary-references-and-lent-twice.test.ts`: 7
* `engines/loan-home/test/together.test.ts`: 6
* `engines/loan-home/test/two-venues.test.ts`: 8
* `engines/loan-home/test/when.test.ts`: 20
