# My Year: test run, steps inside Forge and real data runs

Made by `tools/test-run-bz.py` on 2026-12-10 03:24 UTC, from a fresh run. Nothing is written when a test fails.

## Tests, run fresh

| Package | Folder | Passed | Failed |
| --- | --- | --- | --- |
| Engine (the ledger, size rule, sentence checker, forgotten work, Say it stronger) | `packages/engines/my-year` | 240 | 0 |
| App (the Forge app: reads, draft, export, Rovo actions, MCP tools, reminder) | `apps/my-year` | 317 | 0 |
| **All** | | **557** | **0** |

Per file:

| File | Tests |
| --- | --- |
| `packages/engines/my-year/test/actions.test.ts` | 11 |
| `packages/engines/my-year/test/check-this.test.ts` | 8 |
| `packages/engines/my-year/test/claims-and-names.test.ts` | 8 |
| `packages/engines/my-year/test/counts-by-verb.test.ts` | 9 |
| `packages/engines/my-year/test/imported-items.test.ts` | 7 |
| `packages/engines/my-year/test/inflated-and-joined.test.ts` | 20 |
| `packages/engines/my-year/test/my-year.test.ts` | 40 |
| `packages/engines/my-year/test/ownership-and-points.test.ts` | 17 |
| `packages/engines/my-year/test/privacy.test.ts` | 6 |
| `packages/engines/my-year/test/real-shaped-sentences.test.ts` | 44 |
| `packages/engines/my-year/test/sentences-and-periods.test.ts` | 37 |
| `packages/engines/my-year/test/starter-year-and-recency.test.ts` | 2 |
| `packages/engines/my-year/test/stronger-and-grouped.test.ts` | 12 |
| `packages/engines/my-year/test/unsized-and-opinion.test.ts` | 19 |
| `apps/my-year/test/agent-actions.test.ts` | 10 |
| `apps/my-year/test/agent-note.test.ts` | 3 |
| `apps/my-year/test/before-and-after.test.ts` | 21 |
| `apps/my-year/test/claims-and-first-draft.test.ts` | 22 |
| `apps/my-year/test/emptysite.test.ts` | 22 |
| `apps/my-year/test/export-and-form.test.ts` | 10 |
| `apps/my-year/test/export.test.ts` | 4 |
| `apps/my-year/test/fair-use.test.ts` | 10 |
| `apps/my-year/test/finished-by-others.test.ts` | 24 |
| `apps/my-year/test/graph-call.test.ts` | 1 |
| `apps/my-year/test/graph-is-off.test.ts` | 3 |
| `apps/my-year/test/graph-names.test.ts` | 2 |
| `apps/my-year/test/imported-items-read.test.ts` | 3 |
| `apps/my-year/test/listing-copy.test.ts` | 9 |
| `apps/my-year/test/listing-manifest.test.ts` | 4 |
| `apps/my-year/test/note-on-work-item.test.ts` | 14 |
| `apps/my-year/test/one-name.test.ts` | 3 |
| `apps/my-year/test/period-words-and-stronger.test.ts` | 12 |
| `apps/my-year/test/periods-and-saving.test.ts` | 13 |
| `apps/my-year/test/permissions.test.ts` | 3 |
| `apps/my-year/test/personal-data.test.ts` | 7 |
| `apps/my-year/test/presentation.test.ts` | 12 |
| `apps/my-year/test/privacy-and-forms.test.ts` | 12 |
| `apps/my-year/test/project-headline-and-notes.test.ts` | 9 |
| `apps/my-year/test/real-thirty-days.test.ts` | 6 |
| `apps/my-year/test/screen-words.test.ts` | 9 |
| `apps/my-year/test/security.test.ts` | 22 |
| `apps/my-year/test/sizes-and-sentences.test.ts` | 22 |
| `apps/my-year/test/weekly-reminder.test.ts` | 7 |
| `apps/my-year/test/wiki-door-and-hints.test.ts` | 10 |
| `apps/my-year/test/year-tab-and-next-steps.test.ts` | 8 |

Every test by name is in `PROOF.md` in this folder.

## Steps run inside Forge

Copied from `PROOF.md`. The self check is a secured test function of the app that is removed from the production copy. It was run after the last code change of the day.

Run on 9 December 2026, on the development site, by the app's own self check (a secured test function that is removed from the production copy).

#### The self check inside Forge: 11 of 11 steps passed

| | Step | What came back |
| --- | --- | --- |
| pass | the sample year headline | You finished 143 things this year. Your draft leaves out 5 of your 10 largest pieces of work, all from before June. |
| pass | a made up key is refused | PG-999 is not in your ledger |
| pass | a number for the wrong noun is refused | The number 14 is not a count in your ledger |
| pass | forgotten work | Your draft leaves out 5 of your 10 largest pieces of work, all from before June. |
| pass | a draft is stored under its own account only | another account reads nothing |
| pass | the account is in the report while data is stored, and gone after the erase | {"before": 2, "after": 1} |
| pass | the first question of the sample project is allowed by the permissions the app holds | {"permissionsQuestion": 200, "oldWhoAmIQuestion": 401} |
| pass | my-counts runs inside Forge for an account with no work | {"headline": "You finished nothing this year.", "notCounted": null} |
| pass | save-section refuses a mark that is not in the ledger and changes nothing | Not saved. "I led the billing rewrite [PG-999].": PG-999 is not in your ledger. Nothing was changed. |
| pass | save-section refuses a sentence with no proof mark | Not saved. "I led the billing rewrite.": It has no proof mark. Nothing was changed. |
| pass | check-my-draft judges and saves nothing | [{"sentence": "I gave 14 reviews [PG-1].", "reason": "PG-1 is not in your ledger"}] |

## Real data runs

Each file below is in this folder. Its first part is copied here; the rest (method, limits, what it does not show) is in the file.

### `REAL-SENTENCES.md`

# My Year's checker on real sentences, and on 299 real years

Read on 8 and 9 December 2026 from Apache's public Jira (issues.apache.org), no sign in. Nothing here names a person or a work item.

**Names on screen.** This file uses the words the screen shows: "Backed by your work" (the sentence says only what the cited work holds, or the item and the numbers match), "Needs a look" and "Refused".

**Headline.** 152 true first-person sentences about their own work ("I fixed the build", "I created a test") were taken from comments that
Apache contributors wrote on items assigned to them, 61 people in all. Each was given the item's proof mark and run through the checker
against that person's own 2025 ledger. The first version **refused 35 of the 152 and showed 2 as "Backed by your work (every word)"**. Of the 18 refusals in the half read afterwards, 13 took a name for a
count ("PR #6716", "KAFKA-18622", "4.17", "Map 3", a file name). After fixes made with tests first: **10 refused, 78 "Backed by your work (item and numbers)", 63 "Needs a look",
1 "Backed by your work (every word)"**. On the half of the people that was not read before the first fixes, refusals went from 18 of 70 to 4 of 70.

### `REAL-YEARS.md`

# Where the large work sits in real years

## Files in this folder

* `PROOF.md`
* `REAL-SENTENCES.md`
* `REAL-YEARS.md`
* `real-years-three.json`
* `real-thirty-days.json`
