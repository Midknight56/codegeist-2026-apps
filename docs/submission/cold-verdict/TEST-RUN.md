# Cold Verdict: the last test run

Run on 2026-12-10 by `node tools/test-run-sp.mjs cold-verdict`, which writes this file only when everything passes.

| What | Result |
| --- | --- |
| Tests (`npx vitest run cold-verdict`) | 414 of 414 passed, in 48 files |
| Browser walks (real screens and server code, the site's answers stood in) | 20 of 20 passed |

## What the walks run, and what they stand in

Real in a walk: the screens, in a headless browser; the server code of the app; the rules engine.

Stood in: the site. Its storage is kept in memory, its answers (projects, work items, attached files, people, pages and the work graph) are written in the walk, and the bridge between screen and server is a local function. No chat model runs: a walk calls an action as the agent would. So a walk proves what the app does with an answer, not that a real site gives that answer.

## Runs on a real Jira site

Seen on a real site, 9 December 2026, in a Rovo chat: the agent wrote the deviation note for record NWD-103 and saved it, naming Rule 6a; the note is on the record (`stills/02-the-agent-writes-the-note.png`).
Seen on a real site, 9 December 2026 (midknight-dev): the unattended step. A logger file attached to a work item through the REST API was listed by the app as arrived within 17 seconds (work item MYS-9). The note the app wrote on the work item itself, "Cold Verdict: the logger file truck_7.csv arrived and is not judged yet. Open the Cold Verdict box on this work item, give the lot number and judge it.", was read back through the REST API, not pictured. A packing list (a `.txt` with no readings) attached after it made no second note, and the Forge logs for the quarter hour held no error line; both were read from the shell. The file was then judged from that work item as lot CSV-7: Release, 2 of 72 allowed hours used (`stills/csv7-judged-live.png`).
Seen on the same real site later that day, with the app on production: three files attached to work item MYS-15 waited as arrived (`stills/attachment-trigger-live.png`) and were judged from that list as lot L-LIVE: 26, 57, then 76 of 72 allowed hours, Release, Release, Hold by rule 6a (`stills/lot-of-three-live.png`). A work item, MYS-17, was opened for the hold, a person rejected it, and the decision was written there as a comment, read back through the REST API (`stills/hold-decided-live.png`, the name blurred). A PDF report attached to MYS-10 was read, 80 readings, Release (`stills/pdf-read-live.png`). With the allowance of a published label, a one trip file that went out of the fridge and back was held by rule 6d (`stills/label-rule-live.png`).
"Find my team" on the real site listed groups that only give access to a product, with a red line. Fixed with tests first: an answer with no team now says so in a plain line and shows no access group. The fixed line was then seen on the real site (`stills/find-my-team-live.png`).
Seen on a real site, 10 December 2026: on a service project the "file arrived" note is internal, on a software project an ordinary comment (`records/internal-note-ito-9689.txt`).
Which pictures are from a real site: those ending `-live`, `stills/lot-held-on-a-real-site.png` and `stills/02-the-agent-writes-the-note.png`. Every other picture is the app's own screens with the site stood in; its names and work item keys are made up for it, and its record numbers are a separate series from the live ones.
The first try of a PDF from a work item had found a fault the walks did not: the work item door listed only CSV, TSV and TXT files. It was fixed with a walk first, and the retry above read the PDF.
Seen at the function boundary, not through the site's own tool connection: an outside agent's calls of `list-lots`, `judge-record` and `simulate-excursion`, written out in `MCP-TRANSCRIPT.txt`. The connection itself needs a signed in site admin.

## The walks

* `apps/cold-verdict/test/arrivals-lot-line-and-many-files.e2e.mjs`: passed
* `apps/cold-verdict/test/chart.e2e.mjs`: passed
* `apps/cold-verdict/test/file-on-open-turned-down-note-and-holds.e2e.mjs`: passed
* `apps/cold-verdict/test/find-my-team-no-team.e2e.mjs`: passed
* `apps/cold-verdict/test/first-form-hours.e2e.mjs`: passed
* `apps/cold-verdict/test/first-screen-and-note-check.e2e.mjs`: passed
* `apps/cold-verdict/test/first-screen-verdict-and-lot-hours.e2e.mjs`: passed
* `apps/cold-verdict/test/handling.e2e.mjs`: passed
* `apps/cold-verdict/test/holds-screen-rename-and-look-ahead.e2e.mjs`: passed
* `apps/cold-verdict/test/judges.e2e.mjs`: passed
* `apps/cold-verdict/test/normal-day-on-screen.e2e.mjs`: passed
* `apps/cold-verdict/test/outside-agent-calls-tools.e2e.mjs`: passed
* `apps/cold-verdict/test/pdf.e2e.mjs`: passed
* `apps/cold-verdict/test/product-first-use.e2e.mjs`: passed
* `apps/cold-verdict/test/record-one-action-and-decided-headline.e2e.mjs`: passed
* `apps/cold-verdict/test/record-screen-and-work-item-box.e2e.mjs`: passed
* `apps/cold-verdict/test/records-and-holds-one-action.e2e.mjs`: passed
* `apps/cold-verdict/test/templates-and-team-for-holds.e2e.mjs`: passed
* `apps/cold-verdict/test/work-item-box-rejected-lot-and-dates.e2e.mjs`: passed
* `apps/cold-verdict/test/work-item-file-and-hold-decision.e2e.mjs`: passed

## The test files

Together they add up to 414 tests in 48 files: the app's own and its rules engine's.

* `apps/cold-verdict/test/arrival-rights.test.ts`: 6
* `apps/cold-verdict/test/fair-use-every-entry.test.ts`: 8
* `apps/cold-verdict/test/graph.test.ts`: 8
* `apps/cold-verdict/test/guide-and-page-words.test.ts`: 4
* `apps/cold-verdict/test/lot-note.test.tsx`: 6
* `apps/cold-verdict/test/privacy.test.ts`: 1
* `apps/cold-verdict/test/saveorder.test.ts`: 1
* `apps/cold-verdict/test/scopes.test.ts`: 1
* `apps/cold-verdict/test/server-decisions-products-and-versions.test.ts`: 7
* `apps/cold-verdict/test/server-many-records-and-lot-record.test.ts`: 5
* `apps/cold-verdict/test/server-monthly-limit-and-ticket-product.test.ts`: 9
* `apps/cold-verdict/test/server-products-holds-and-work-items.test.ts`: 5
* `apps/cold-verdict/test/server-reading-records-and-allowance.test.ts`: 13
* `apps/cold-verdict/test/server-thousands-of-records-and-decisions.test.ts`: 4
* `apps/cold-verdict/test/texts-match-code.test.ts`: 5
* `apps/cold-verdict/test/writeup-facts.test.ts`: 5
* `engines/cold-verdict/test/access.test.ts`: 8
* `engines/cold-verdict/test/actions.test.ts`: 20
* `engines/cold-verdict/test/allowance-in-days.test.ts`: 2
* `engines/cold-verdict/test/analysis.test.ts`: 14
* `engines/cold-verdict/test/big-files-bands-and-true-notes.test.ts`: 12
* `engines/cold-verdict/test/checks.test.ts`: 16
* `engines/cold-verdict/test/decisions-notes-and-dates.test.ts`: 16
* `engines/cold-verdict/test/deleted-allowance.test.ts`: 1
* `engines/cold-verdict/test/first-button-and-untidy-file.test.ts`: 4
* `engines/cold-verdict/test/forget.test.ts`: 4
* `engines/cold-verdict/test/guess.test.ts`: 1
* `engines/cold-verdict/test/handling.test.ts`: 31
* `engines/cold-verdict/test/lines-on-screen.test.ts`: 3
* `engines/cold-verdict/test/lot-standing-and-auditor-text.test.ts`: 4
* `engines/cold-verdict/test/notes-name-the-deciding-rule.test.ts`: 16
* `engines/cold-verdict/test/pdf-comma-and-ring.test.ts`: 2
* `engines/cold-verdict/test/pdf.test.ts`: 9
* `engines/cold-verdict/test/plain.test.ts`: 1
* `engines/cold-verdict/test/presentation.test.ts`: 6
* `engines/cold-verdict/test/products-decisions-and-note-checks.test.ts`: 11
* `engines/cold-verdict/test/published-label-and-single-stretch.test.ts`: 9
* `engines/cold-verdict/test/published-labels.test.ts`: 9
* `engines/cold-verdict/test/reader-and-rules-careful-cases.test.ts`: 45
* `engines/cold-verdict/test/reader.test.ts`: 14
* `engines/cold-verdict/test/rejected-lot-dates-and-look-ahead.test.ts`: 9
* `engines/cold-verdict/test/sample.test.ts`: 8
* `engines/cold-verdict/test/security.test.ts`: 7
* `engines/cold-verdict/test/short-form-records-and-total-budget.test.ts`: 8
* `engines/cold-verdict/test/starter-templates.test.ts`: 6
* `engines/cold-verdict/test/verdict.test.ts`: 21
* `engines/cold-verdict/test/what-it-means.test.ts`: 7
* `engines/cold-verdict/test/words.test.ts`: 2
