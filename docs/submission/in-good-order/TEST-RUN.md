# In Good Order: test run, steps inside Forge and real data runs

Made by `tools/test-run-bz.py` on 2026-12-10 05:34 UTC, from a fresh run. Nothing is written when a test fails.

## Tests, run fresh

| Package | Folder | Passed | Failed |
| --- | --- | --- | --- |
| Engine (the checks on PDFs and photos, the message guard, the lock) | `packages/engines/in-good-order` | 206 | 0 |
| App (the Forge app: reads, panel, portal, Rovo actions, MCP tools, settings) | `apps/in-good-order` | 344 | 0 |
| **All** | | **550** | **0** |

Per file:

| File | Tests |
| --- | --- |
| `packages/engines/in-good-order/test/blank-and-heic.test.ts` | 13 |
| `packages/engines/in-good-order/test/blur-band.test.ts` | 6 |
| `packages/engines/in-good-order/test/engine.test.ts` | 23 |
| `packages/engines/in-good-order/test/held-out-paraphrases.test.ts` | 5 |
| `packages/engines/in-good-order/test/honest-rewords.test.ts` | 3 |
| `packages/engines/in-good-order/test/other-languages.test.ts` | 9 |
| `packages/engines/in-good-order/test/picture-pages.test.ts` | 6 |
| `packages/engines/in-good-order/test/reassurance-paraphrases.test.ts` | 26 |
| `packages/engines/in-good-order/test/request.test.ts` | 25 |
| `packages/engines/in-good-order/test/reworded-message.test.ts` | 8 |
| `packages/engines/in-good-order/test/scans-and-wording.test.ts` | 26 |
| `packages/engines/in-good-order/test/second-request.test.ts` | 4 |
| `packages/engines/in-good-order/test/structural-guard.test.ts` | 46 |
| `packages/engines/in-good-order/test/unseen-paraphrases.test.ts` | 4 |
| `packages/engines/in-good-order/test/very-large-photos.test.ts` | 2 |
| `apps/in-good-order/test/agent-actions.test.ts` | 11 |
| `apps/in-good-order/test/agent-note.test.ts` | 3 |
| `apps/in-good-order/test/agent.test.ts` | 4 |
| `apps/in-good-order/test/checked-once-and-stale.test.ts` | 19 |
| `apps/in-good-order/test/comments-and-downloads.test.ts` | 19 |
| `apps/in-good-order/test/customer-places-files.test.ts` | 22 |
| `apps/in-good-order/test/customer-says-what-to-do.test.ts` | 9 |
| `apps/in-good-order/test/emptysite.test.ts` | 25 |
| `apps/in-good-order/test/events.test.ts` | 6 |
| `apps/in-good-order/test/fair-use-every-entry.test.ts` | 16 |
| `apps/in-good-order/test/fair-use-held-requests.test.ts` | 14 |
| `apps/in-good-order/test/first-page-on-the-card.test.ts` | 10 |
| `apps/in-good-order/test/graph-call.test.ts` | 1 |
| `apps/in-good-order/test/graph-is-off.test.ts` | 2 |
| `apps/in-good-order/test/graph-names.test.ts` | 5 |
| `apps/in-good-order/test/hand-edited-message.test.ts` | 4 |
| `apps/in-good-order/test/near-copy-photo.test.ts` | 3 |
| `apps/in-good-order/test/no-account-ids.test.ts` | 3 |
| `apps/in-good-order/test/one-main-button.test.ts` | 3 |
| `apps/in-good-order/test/one-name.test.ts` | 2 |
| `apps/in-good-order/test/own-workflows.test.ts` | 5 |
| `apps/in-good-order/test/page-view-and-sent-before.test.ts` | 6 |
| `apps/in-good-order/test/permissions.test.ts` | 3 |
| `apps/in-good-order/test/portal-layout.test.ts` | 5 |
| `apps/in-good-order/test/portal-panel.test.ts` | 6 |
| `apps/in-good-order/test/presentation.test.ts` | 15 |
| `apps/in-good-order/test/project-role.test.ts` | 3 |
| `apps/in-good-order/test/same-names-and-slots.test.ts` | 17 |
| `apps/in-good-order/test/sample-workflow-rule.test.ts` | 17 |
| `apps/in-good-order/test/screen-words.test.ts` | 5 |
| `apps/in-good-order/test/security.test.ts` | 17 |
| `apps/in-good-order/test/seen.test.ts` | 8 |
| `apps/in-good-order/test/selftest-meter.test.ts` | 3 |
| `apps/in-good-order/test/unchecked-and-reworded.test.ts` | 32 |
| `apps/in-good-order/test/write-up-shows-real-answers.test.ts` | 21 |

Every test by name is in `PROOF.md` in this folder.

## Steps run inside Forge

Copied from `PROOF.md`. The self check is a secured test function of the app that is removed from the production copy. It was run on 10 December 2026 (UTC) on the last build, after every change to the monthly use limit and its screens.

Run on 10 December 2026 at 3:31 AM UTC, on the development site, by the app's own self check (a secured test function that is removed from the production copy). The build is the last one: monthly use limit, large photo rule, held request rule and the screens past the limit.

#### The self check inside Forge: 8 of 8 steps passed

| | Step | What came back |
| --- | --- | --- |
| pass | load the sample and test it | {"key": "ITS-6345", "requestType": "Ask a question", "summary": "6 documents needed. 3 pass. Page 2 is blank. One file is locked. One photo is too blurred.", "ms": 17704} |
| pass | saved again sign | ["Saved again 2 days after it was made (last tool: Photo Editor 9)"] |
| pass | the lock refuses | 3 required documents do not pass |
| pass | test again | 6 documents needed. 3 pass. Page 2 is blank. One file is locked. One photo is too blurred. |
| pass | clean copies turn it green | 6 documents needed. 6 pass. |
| pass | documents complete | {"at": "2026-12-10T03:31:42.191Z", "overridden": false} |
| pass | state reads | {"files": 9, "fairUse": {"ok": true, "usedGbSeconds": 168.3, "usedRuns": 90, "capGbSeconds": 500, "capRuns": 300}} |
| pass | remove the sample | Removed 1 request and 9 files. Nothing else was touched. |

The request in the first row is always the starter request, "Open a business account (Harlow Mutual)". Its request type is the first one in the project that asks for only a summary and a description ("Ask a question" in project ITS), as `createServiceRequest` in `apps/in-good-order/src/jira.ts` picks it. The step names are the test's own words: "sample" in a step name means the starter request.

## Live check of the admin press "Add the workflow rule"

On the development site, on an existing service project the app did not make (Commercial Legal Service Desk, whose key was renamed, so its workflows carry the old key), the self check ran (10 December 2026, UTC) the real code path of the press on a temporary work item, read the rule back from Jira's own workflow, pressed again, and then put the project back. (The sample request in these checks takes the first request type of the project it is loaded into whose only required fields are the summary and the description: in ITS that is "Ask a question", in the project the app makes it is "Open a business account". The summary is "Open a business account (Harlow Mutual)" in both.) The answers:

| | Step | What came back |
| --- | --- | --- |
| pass | the rule is not on the project before the press | `{"stepsIntoDone": 1}` |
| pass | the press answers that the rule is on | `"The rule is on this project's workflow. Jira now refuses Resolved until the documents are complete."` |
| pass | Jira's own workflow holds the rule on every step into Done | `{"stepsIntoDone": 1}` |
| pass | a second press changes nothing | `"The rule is on this project's workflow. Jira now refuses Resolved until the documents are complete."` |
| pass | the project is put back (rule off, mark gone, work item deleted) | `"CLSD-28"` |

Before that, an admin had pressed the same button by hand on a request in that project (CLSD-6, 9 December 2026, development site), and tried "Mark as done" with the resolution Done. The panel with the answer, and Jira's own refusal:

![The panel after the press: "The rule is on this project's workflow"](stills/press-rule-added-live.png)

![Jira refuses Mark as done: "The documents are not complete. Open the Documents panel on this request."](stills/jira-refuses-done-live.png)

Raw answer of the self check (`docs/reports/in-good-order/selftest-press-live.json`):

```json
{
 "ok": true,
 "steps": [
  {
   "step": "the rule is not on the project before the press",
   "ok": true,
   "detail": {
    "stepsIntoDone": 1
   }
  },
  {
   "step": "the press answers that the rule is on",
   "ok": true,
   "detail": "The rule is on this project's workflow. Jira now refuses Resolved until the documents are complete."
  },
  {
   "step": "Jira's own workflow holds the rule on every step into Done",
   "ok": true,
   "detail": {
    "stepsIntoDone": 1
   }
  },
  {
   "step": "a second press changes nothing",
   "ok": true,
   "detail": "The rule is on this project's workflow. Jira now refuses Resolved until the documents are complete."
  },
  {
   "step": "the project is put back (rule off, mark gone, work item deleted)",
   "ok": true,
   "detail": "CLSD-28"
  }
 ]
}
```

## Real data runs

Each file below is in this folder. Its first part is copied here; the rest (method, limits, what it does not show) is in the file.

### `REAL-PDFS.md`

# The PDF checks on 484 real public documents

Run on 9 December 2026. The app's own code (`testFile`, with pdf.js as it runs in a Forge function: no page renderer), nothing else.

**Headline.** In 484 real PDFs (12,789 pages) collected from public web sites, the checks passed 448 files (92.6%), refused 23 (4.8%) and said "cannot tell" for 13 (2.7%).
Every refusal was a blank page. A second program (PyMuPDF), run on the same files, agreed that 36 of the 55 refused pages hold nothing at all, and a sheet of 12 of the other 19
pages (the rest are in the same files) shows a page with only its page number, which the app calls blank by design. I found no wrong refusal. A file took a median 44 ms to check, 375 ms or less for 95 files in 100, and 2.6 seconds at most.

### `REAL-PHOTOS.md`

# The checks on real phone photos

None of these photos set a limit. The sample was drawn at random (seed 7) and fixed before the first run.

* Source: SmartDoc-QA, Nayef, Luqman, Prum, Eskenazi, Chazalon and Ogier, CBDAR 2015. Licence CC BY 4.0. https://zenodo.org/records/5293201
* Sample: 150 photos, 25 for each of 2 phones and 3 kinds (no added blur, motion blur, out of focus).
* Truth: the set's own character accuracy from the FineReader text recognition program.
* The photos are not in this repository.

Command:

    npx vite-node packages/engines/in-good-order/bench/real-photos.ts <folder with the 150 photos and labels.json>

Output, 8 December 2026, default limits:

    photos 150; refused as blurred: readable 1 of 20, half readable 11 of 21, unreadable 75 of 109
    none: refused as blurred 16 of 50; of the unreadable 12 of 29; of the readable 0 of 15
    motion: refused as blurred 36 of 50; of the unreadable 31 of 43; of the readable 0 of 0
    focus: refused as blurred 35 of 50; of the unreadable 32 of 37; of the readable 1 of 5
    other failures {"T5":87}
    slowest ms 530

### `REAL-INCOMPLETE-FILES.md`

# How often a real file is closed because it is incomplete

Source: the public US mortgage application data (HMDA) for 2024, read through the CFPB data browser
(`https://ffiec.cfpb.gov/v2/data-browser-api/view/nationwide/aggregations?years=2024&actions_taken=<code>`).
The meaning of each code is the data field list, `action_taken`: "5 - File closed for incompleteness"
(`https://ffiec.cfpb.gov/documentation/publications/loan-level-datasets/lar-data-fields`). Read on 9 Dec 2026.
Script: `packages/engines/in-good-order/bench/hmda-incomplete.mjs 2024`.

| Code | What happened to the application | Applications | Share |
| --- | --- | ---: | ---: |
| 1 | Loan originated | 6,197,085 | 57.48% |
| 2 | Approved, not accepted | 361,232 | 3.35% |
| 3 | Denied | 2,103,462 | 19.51% |
| 4 | Withdrawn by the applicant | 1,538,273 | 14.27% |
| 5 | File closed for incompleteness | 581,940 | 5.40% |
| | All applications (codes 1 to 5) | 10,781,992 | |

What it shows: in 2024, 581,940 of 10,781,992 US mortgage applications (5.4%) ended because the lender could not get the
documents it needed. Each is a case where a person asked for more and did not get a usable answer.

What it does not show: it does not say how many files were unreadable (a blank page, a locked file, a blurred photo) and
how many were never sent. It is mortgages, not claims or onboarding. Purchased loans (code 6) are not applications and are left out.
The length of one chase is measured on a public tracker, not on a document desk: MongoDB's Jira (jira.mongodb.org), every stay in the status "Waiting For User Input" or "Waiting for Reporter" from 16 December 2024 to 15 December 2025. 312 stays on 222 work items: median 2.3 days, mean 8.4, a quarter 13.8 or more, 130 under one day. Script: `packages/engines/in-good-order/bench/chase-days.py`; numbers: `real-chase-days.json`. The cost of one contact is a published range for a 10-minute service desk ticket ($10 to $25, Rumburg, HDI, 2017, thinkhdi.com/library/supportworld/2017/metric-of-month-service-desk-cost-per-ticket). Counting one chase as one contact is our assumption. The 4.8% of public PDFs with a blank page is the rate for published documents, not for a desk. On 150 real phone photos the blur check passes 19 of the 109 that text recognition could not read (REAL-PHOTOS.md).

## Files in this folder

* `PROOF.md`
* `REAL-PDFS.md`
* `REAL-PHOTOS.md`
* `REAL-INCOMPLETE-FILES.md`
* `real-chase-days.json`
* `selftest-press-live.json` (raw answer of a live run on the development site)
