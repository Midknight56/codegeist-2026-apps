# Between Queues: test run and live record

Made by `apps/between-queues/tools/test-run.mjs` on 2026-12-12 04:10 UTC. Nothing is written when a test fails.

## Tests, run fresh

| Package | Folder | Passed | Failed |
| --- | --- | --- | --- |
| Engine (rule reader, possible tickets, split, repair, set repair, saved check, pairs) | `packages/engines/between-queues` | 126 | 0 |
| App (Jira reads, write and undo, filter edit guard, scheduled watch, set repair, Rovo actions and MCP tools, page helpers) | `apps/between-queues` | 441 | 0 |
| **All** | | **567** | **0** |

What they test:

| Kind | Passed |
| --- | --- |
| Product logic: the engine, the server and the page code | 401 |
| The write-up, the judge files, captions, picture counts and the public copy's rules | 166 |

The shared kit (`packages/kit`, used by every app in this repository) has its own tests. They are not in these counts.

Per file:

| File | Tests | Kind |
| --- | --- | --- |
| `packages/engines/between-queues/test/community.test.ts` | 11 | product logic |
| `packages/engines/between-queues/test/desk.test.ts` | 5 | product logic |
| `packages/engines/between-queues/test/engine.test.ts` | 73 | product logic |
| `packages/engines/between-queues/test/pairs.test.ts` | 8 | product logic |
| `packages/engines/between-queues/test/relate.test.ts` | 29 | product logic |
| `apps/between-queues/test/community-terms.test.ts` | 5 | write-up or pictures |
| `apps/between-queues/test/core.test.ts` | 5 | product logic |
| `apps/between-queues/test/desk-not-search.test.ts` | 3 | write-up or pictures |
| `apps/between-queues/test/desk-run.test.ts` | 5 | product logic |
| `apps/between-queues/test/devpost-form.test.ts` | 10 | product logic |
| `apps/between-queues/test/doc-counts.test.ts` | 2 | write-up or pictures |
| `apps/between-queues/test/film-presses.test.ts` | 11 | product logic |
| `apps/between-queues/test/filter-gone-name.test.ts` | 2 | product logic |
| `apps/between-queues/test/first-screen.test.ts` | 16 | write-up or pictures |
| `apps/between-queues/test/labels-match-screens.test.ts` | 7 | write-up or pictures |
| `apps/between-queues/test/marketplace-terms.test.ts` | 6 | write-up or pictures |
| `apps/between-queues/test/no-email.test.ts` | 3 | write-up or pictures |
| `apps/between-queues/test/no-owner-name.test.ts` | 5 | write-up or pictures |
| `apps/between-queues/test/numbers-match-counts.test.ts` | 5 | write-up or pictures |
| `apps/between-queues/test/one-filled-button.test.ts` | 7 | write-up or pictures |
| `apps/between-queues/test/one-ticket-words.test.ts` | 3 | product logic |
| `apps/between-queues/test/one-unread-word.test.ts` | 2 | product logic |
| `apps/between-queues/test/own-copy.test.ts` | 4 | product logic |
| `apps/between-queues/test/page-parts.test.tsx` | 77 | product logic |
| `apps/between-queues/test/page-start.test.ts` | 3 | product logic |
| `apps/between-queues/test/plain-errors.test.ts` | 2 | product logic |
| `apps/between-queues/test/plain-kinds.test.ts` | 22 | product logic |
| `apps/between-queues/test/presentation.test.ts` | 7 | product logic |
| `apps/between-queues/test/privacy-reads.test.ts` | 4 | write-up or pictures |
| `apps/between-queues/test/recorded-jira.test.ts` | 3 | product logic |
| `apps/between-queues/test/round-43.test.ts` | 13 | write-up or pictures |
| `apps/between-queues/test/round-44.test.ts` | 18 | write-up or pictures |
| `apps/between-queues/test/round-45.test.ts` | 19 | write-up or pictures |
| `apps/between-queues/test/round-46.test.ts` | 11 | write-up or pictures |
| `apps/between-queues/test/round-47.test.ts` | 9 | write-up or pictures |
| `apps/between-queues/test/round-48.test.ts` | 28 | write-up or pictures |
| `apps/between-queues/test/round-49.test.ts` | 2 | write-up or pictures |
| `apps/between-queues/test/scope-predict.test.ts` | 2 | product logic |
| `apps/between-queues/test/scopes.test.ts` | 2 | product logic |
| `apps/between-queues/test/server.test.ts` | 102 | product logic |
| `apps/between-queues/test/unread-card.test.ts` | 13 | product logic |
| `apps/between-queues/test/watch-words.test.ts` | 3 | write-up or pictures |

What the tests prove, and what they do not. `server.test.ts` runs the app against a fake Jira, and that fake answers each search with the engine's own reader. So those tests prove the app's flow (saving, writing, undo, partial reads, the daily run), not that the reader agrees with Jira. The independent proof is elsewhere: `recorded-jira.test.ts` replays Jira's own recorded answers for 10 rules on 166 real XWiki tickets and fails on any search it has no recording for, the reader-against-Jira files in PROOF.md compare keys with Jira's own search, and the live records below read a real Jira site.

The daily run at scale. `server.test.ts`, "round 41: the daily run at scale", saves 200 checks for 10 people (20 each, the most one person may keep) and gives each check 2.7 s on a stood in clock, the speed of the first daily run below (3 in 8,135 ms). One run checks 7 and leaves 193 waiting, because the 8th would start at 21.6 s, past the 20 s budget. Each next run goes on in order from the first check the last run did not reach, with no repeats, and all 200 have had their turn after 29 runs, not after 28. With the budget check taken out, 3 of these 4 fail; with the start point taken out, 2 of them fail.

## Which sample each live record and picture used

Two samples were made on our development site on 9 December 2026, both from the same public Hadoop week of 10 tickets.
First the component sample on project BQ (filter "BQ every other component", `component != common`). Our account could
not delete its tickets, so "Let go of the sample, keep its tickets" released them, deleting nothing. Then the labels sample
on project BQL (filter "BQL every other label", `labels != common`), the one the guide and the pictures use.

| Sample | Live records | Pictures |
| --- | --- | --- |
| Labels, project BQL | The daily run at 13:27 UTC on 10 December 2026 (below); `raw/live-first-screen-jira-labels-2026-12-09.json`; the filter edit run on "BQL every other label", 3:01 PM and 3:02 PM site time on 10 December 2026, in PROOF.md | Stills 14, 24, 29, 30 and 31, gallery 02, 03 and 10, taken live |
| Component, project BQ | The first screen, the write and undo, and the 11:06 UTC scheduled watch run (below); the first filter edit run, on "BQ every other component" on 9 December 2026, in PROOF.md | The 9 film frames in `film/guard-live/`, taken live (they show the filter "BQ every other component") |
| None: the page on a stand-in site, labels sample on BQL | none | Stills 08 to 13, 18 and 22 (built by `tools/shot.mjs`) |

## Live: the first screen on a site with saved filters (development site)

Called the same `opening` handler the page calls on first open, with the sample project in place. The self test runs it
as the app, because no person is signed in to a web call; on the page it runs as the person. It read 106 saved
filters and queues (the handler's own count in this run), found 1 pair meant to split one project, checked 1, and opened on
"BQ common" and "BQ every other component" inside `project = BQ`: "10 tickets. 4 missing. 0 in both queues." Missing: BQ-5, BQ-3, BQ-2, BQ-1.
The sample's tickets copy the public Hadoop week in order, so BQ-1, BQ-2, BQ-3 and BQ-5 stand for HADOOP-16295,
HADOOP-16296, HADOOP-16297 and HADOOP-16300, the four with no component. No still shows this run: still 18 is the same kind of screen on the stand-in page (project BQL, 2 pairs).

## Live: write the repair into a saved filter, then undo (development site, 2026-12-09)

This run was on the component sample on project BQ, so its filters read `component`. Stills 09 and 10 show the same steps on the labels sample, where the filter is "BQL every other label" (`labels != common`).

Run on `one-atlas-jxyk.atlassian.net` through the same handlers the page calls (`writeRepair`, `undoRepair`,
`runCheck`, and `watchAll`, the watch job's own function), on the sample project's two real saved filters. The filter
text is read from Jira with `GET /rest/api/3/filter/{id}` before and after each change. The raw answer is
`LIVE-WRITE-UNDO.txt` in this folder; every line below is copied from it.

| Step | What Jira held or the app said |
| --- | --- |
| Before | Filter "BQ every other component": `project = BQ AND component != common`. Check: "10 tickets. 4 missing. 0 in both queues." Missing: BQ-5, BQ-3, BQ-2, BQ-1 |
| Save as a check | Remembers 4 tickets: BQ-5, BQ-3, BQ-2, BQ-1 |
| Preview the repair | Text to confirm: `project = BQ AND (component != common OR component is EMPTY)`. Tested on the same tickets: "10 tickets. 0 missing. 0 in both queues." |
| Write with any other text | Refused: "The repair changed since you looked, so nothing was written. Preview the repair again." |
| Write the confirmed text | Old: `project = BQ AND component != common`. Stored: `project = BQ AND (component != common OR component is EMPTY)`. Read back from Jira: `project = BQ AND (component != common OR component is EMPTY)`. Same as asked: true. Check: "10 tickets. 0 missing. 0 in both queues." |
| Run the saved check | "Passed. All 4 remembered tickets reach one queue each." |
| Watch job | "Passed. All 4 remembered tickets reach one queue each." |
| Undo | Read back from Jira: `project = BQ AND component != common` |
| Check again | "10 tickets. 4 missing. 0 in both queues." Missing: BQ-5, BQ-3, BQ-2, BQ-1 |
| Watch job | "Failed. 4 of 4 remembered tickets are in the wrong place: BQ-5, BQ-3, BQ-2, BQ-1." Rule change since the pass: second rule, then `project = BQ AND (component != common OR component is EMPTY)`, now `project = BQ AND component != common` |
| Run the saved check | "Failed. BQ-5 is in neither queue, it should be in the second queue. ..." |
| Hand to the real scheduled watch | The failing check was copied, unchanged, into the site's real storage under the self test's own account at 10:58:09 UTC, where the scheduled trigger runs it |
| Clean up | The self test's copy deleted; undo records left: 0. After the real scheduled run (below): the handed check removed, then the self test's own sample on the development site one-atlas-jxyk.atlassian.net, on the morning build (before 11:11 UTC), whose sample still made its own project: "Removed 10 work items, 1 project, 3 items. Nothing else was touched.". The current build makes no project. |

The two Watch job rows above are the self test calling the watch job's function by hand, right after the write
(10:58:03 UTC) and right after the undo (10:58:07 UTC).

## Live: the daily run that still 14 and gallery 03 show (development site)

The labels sample's saved check on project BQL (filters "BQL common" and "BQL every other label"), failing on purpose.
The daily trigger ran by itself at 13:27 UTC (8:27 AM Jamaica time) on 10 December 2026, its first run after version 7.31.0 made the watch daily. Its own log line:

`watch site: {"at":"2026-12-10T13:27:09.814Z","owners":1,"checked":3,"passed":0,"failed":2,"unread":1,"waiting":0,"stopped":false,"ms":8135}`

The card in still 14 reads "Daily watch, Dec 10, 8:27 AM:" and then "Failed. 4 of 4 remembered tickets are in the wrong place: BQL-5, BQL-3, BQL-2, BQL-1."
The other two of the 3: the Facilities service desk failed (its card under "Your saved service desk" showed a failed daily badge, read live on the Saved checks tab by the project lead at about 9:10 AM Jamaica time), and the check on project BQ is the unread 1 (its card, above the BQL card in still 14, has a grey "Not read" badge, the person's own older pass after "Your last run", and the daily line "The daily run could not read this check to the end. Run it yourself.", stored before version 8.0.0 added the reason to that line; under it, "The rules are not shown, because a filter or queue behind this check could not be read as you.").
The runs before version 7.31.0 made the watch daily: `raw/hourly-watch-log-dev-2026-12-09.txt`.

## Live: an earlier real scheduled watch run, on the self test's handed check (development site)

This run was on project BQ, before the BQL sample existed. Nobody called it. The scheduled trigger ran by itself and stored this on the handed check:

| What | Value |
| --- | --- |
| Function | `watchFn` (the scheduled trigger, before version 7.31.0 made the watch daily), invocation `bcf27073-fe55-4f48-9dd9-94d0057d2d9b` |
| When | 2026-12-09T11:06:00.953Z (8 minutes after the hand-over) |
| Its log line | `watch site: {"at":"2026-12-09T11:06:00.952Z","owners":1,"checked":1,"passed":0,"failed":1,"unread":0,"stopped":false,"ms":2588}` |
| What it stored | "Failed. 4 of 4 remembered tickets are in the wrong place: BQ-5, BQ-3, BQ-2, BQ-1." Rule change since the pass at 10:58:03 UTC: second rule, then `project = BQ AND (component != common OR component is EMPTY)`, now `project = BQ AND component != common` |

Read back with the self test step `read-watch`; the log line is from
`forge logs -e development --verbose`.

The watch job runs as the app, so beyond the check's own remembered tickets it names only tickets Jira's permission check clears for the owner
(`apps/between-queues/server/core.ts`, `watchOf` and `withNew`; tests "names a ticket made after the save" and "flags a check that fails after a filter edit, by key and with
the rule change since it last passed").
