# Out for Delivery: test run and live record

Made by `apps/out-for-delivery/scripts/test-run.mjs` on 2026-12-10 06:12 UTC. Nothing is written when a test fails.

## Live records

Names used here: MOB, MOBL and MP are ordinary test projects on the app's development site (a key such as MP-10 is one work item there), ITO is a service project there, and OFDS is the starter project the app makes; S1 to S8 are the studies in `STUDIES.md`; "rule N" is a rule of the app in `RULES-OFF.md`, each with a test that fails when the rule is switched off.

The main flow ran on a real Jira Cloud site (the app's development site), on real public fixes. Each record below is
in the `records/` folder. Live records come first; the saved reads are real answers replayed by the tests.

| File | What it proves | Day | Kind |
| --- | --- | --- | --- |
| `records/marketplace-hand-search-2026-12-10.md` | A search by hand of the Atlassian Marketplace, five phrases, first page of each: names and our reading, not a full survey | 10 Dec 2026, 6:05 AM UTC | Live from public sites |
| `records/internal-note-ito-9689.txt` | A wake on a real service project: the comment is an internal note, it quotes the public workaround line and not the internal one (ITO-9689) | 10 Dec 2026, 5:21 AM UTC | Live on the development site |
| `records/live-wake-mp-11.txt` | A live wait that ended on the new build: MP-11 waited for pnpm issue 18816; the first hourly sweep queued its next read with a delay, and that read found pnpm 12.29.0 on npm and woke it | 10 Dec 2026, 1:45 AM UTC | Live on the development site |
| `records/live-wake-mob-22.txt` | The main flow on a real Jira site: MOB-22, an ordinary work item, said "Blocked by" yt-dlp issue 17840; the app followed it to yt-dlp 2026.12.06 on PyPI and woke it with one comment and the field, and took the flag off (the run put the flag on first, through the app's development test route, so the history names the app) | 9 Dec 2026, 10:02 AM UTC | Live on the development site |
| `records/wake-on-ofds-4.txt` | A starter work item woken on the development site: the comment, "Upstream fix" set to "On the registry", the flag taken off | 8 Dec 2026, 11:29 PM UTC | Live on the development site |
| `records/rovo-live-production-2026-12-09.txt` | Rovo chat on the production install, agent Out for Delivery: the replies for pydantic 13993 and aiohttp 13830, word for word, with the times sent and answered, and both replies again after the copy note | 9 Dec 2026, 7:11 PM to 9:25 PM UTC | Live on the production install |
| `records/copied-fix-wake-mys-16-production.txt` | A wake on a real work item, MYS-16, for aiohttp pull request 13830: the comment word for word, saying the fix was copied into v3.14.4, and the panel | 9 Dec 2026, 9:26 PM UTC | Live on the production install |
| `records/silent-replay-mp.txt` | The 11 public work items left silent after their fix shipped, each copied to the development site Blocked by the same link: 10 woken in 6.5 to 16.0 seconds, MP-19 after the Maven fix (rule 68) | 9 Dec 2026, 6:53 PM UTC | Live on the development site |
| `records/rovo-mcp-handlers-live.txt` | The functions behind the Rovo actions and the MCP tools answering live: where_is_the_fix on aiohttp 13830 (On the registry, 3.14.4) and wait_or_work_around on uv 23576 (Wait) | 9 Dec 2026, 6:52 PM UTC | Live on the development site |
| `records/live-wait-mp-10-11.txt` | Two work items waiting live on unreleased fixes: MP-10 on uv issue 23576, MP-11 on pnpm issue 18816, both at "Fixed" | 9 Dec 2026, 5:17 PM UTC | Live on the development site |
| `records/gitlab-wake-mp-8.txt` | A gitlab.com fix followed to the registry on a real site: MP-8, ase issue 2056, tag 3.30.0, ase 3.30.0 on PyPI, woken | 9 Dec 2026, 3:28 PM UTC | Live on the development site |
| `records/gitlab-advice-mp-12.txt` | GitLab advice from the project's own history on a real site: MP-12, ase merge request 4378, "releases only about every 109 days" | 9 Dec 2026, 6:12 PM UTC | Live on the development site |
| `records/workaround-wake-mp-9.txt` | The wake quotes the workaround noted on the work item: MP-9 | 9 Dec 2026 | Live on the development site |
| `records/wake-comment-list-mp-7.txt` | The wake comment as Jira stores it: each stop and its date on its own list line (MP-7) | 9 Dec 2026, 2:50 PM UTC | Live on the development site |
| `records/field-hint-mp.txt` | The panel tells an admin that project MP lacks "Upstream fix" on 2 screens | 9 Dec 2026, 2:39 PM UTC | Live on the development site |
| `records/field-on-screens-mobl.txt` | "Add to 2 screens" on project MOBL: 0 screens showed the field before, 2 after | 9 Dec 2026, 11:12 AM UTC | Live on the development site |
| `records/screens-proof.txt` | The starter project gets the field on its own 3 screens; a team managed project is not touched | 9 Dec 2026 | Live on the development site |
| `records/gadget-live.txt` | The dashboard gadget's answer for MOB-22, MOB-23 and MOB-24 | 9 Dec 2026, 2:21 PM UTC | Live on the development site |
| `records/first-screen-live.txt` | The first screen's live examples with their stop and verdict, after the round 22 deploy | 9 Dec 2026, 4:01 PM UTC | Live on the development site |
| `records/wait-or-work-around-live.txt` | The advice on each live example card, as the page answered inside Forge | 9 Dec 2026, 2:54 PM UTC | Live on the development site |
| `records/github-rate-limit.txt` | GitHub gives the app 5,000 reads an hour, read from Forge; the app keeps each site to 1,200 | 9 Dec 2026, 5:52 PM UTC | Live on the development site |
| `records/lock-proof.txt` | One wake per fix: 20 writes of one new wake claim at once to real Forge storage, 1 wins, the rest are refused (the 20 checks of one fix are a unit test on a stand-in store) | 9 Dec 2026 | Live on the development site |
| `records/lock-run-14.txt` | The same lock run again: 20 tries, 1 winner, the second write refused with KEY_CONFLICT | 9 Dec 2026 | Live on the development site |
| `records/selftest-phase-b.txt` | The self check on the development site: a work item made, its link found, 1 comment, flag off (MOB-18) | 8 Dec 2026 | Live on the development site |
| `records/selftest-phase-c.txt` | The same self check on the final build of that day (MOB-19) | 8 Dec 2026 | Live on the development site |
| `records/selftest-run-14.txt` | The same self check after round 14 (MOB-25) | 9 Dec 2026 | Live on the development site |
| `records/live-read-of-the-examples.txt` | The four examples read live from GitHub, OSV and the registries inside Forge | 8 Dec 2026 | Live on the development site |
| `records/aiohttp-13830-transcript.txt` | aiohttp 13830, merged on 4.0 and shipped only as a copy in 3.14.4, replayed from the live reads | 9 Dec 2026, 5:18 PM UTC | Saved real reads, replayed |
| `records/saved-read-of-the-examples.txt` | The saved copy of the four examples, shown when a site has never read them | 9 Dec 2026, 4:11 PM UTC | Saved real reads, replayed |
| `records/saved-read-of-the-comparison.txt` | The comparison picture (still 17): aiohttp 13830 and rails 58875, read by the engine | 9 Dec 2026 | Saved real reads, replayed |
| `records/saved-read-of-the-busy-gadget.txt` | The busy gadget (still 20): 13 saved real reads shown together | 9 Dec 2026, 5:30 PM UTC | Saved real reads, replayed |
| `records/silent-chart-rows.txt` | The 11 silent work items and their days behind still 18, from the study rows | 9 Dec 2026 | Study rows |

## Tests, run fresh

| Package | Folder | Passed | Failed | Skipped |
| --- | --- | --- | --- | --- |
| Engine (the four stops, registries, release rhythm, wait or work around, wake rules, words, backtest day) | `packages/engines/out-for-delivery` | 121 | 0 | 23 |
| App (tracking and wake on Jira, refusals, Rovo actions, the field on the starter's screens, saved examples) | `apps/out-for-delivery` | 268 | 0 | 0 |
| **All** | | **389** | **0** | **23** |

The skipped tests are the recorder, which reads live public data and saves it as test cases; it runs only when asked
(`RECORD=1`). Each rule was switched off once and at least one test failed each time: `RULES-OFF.md`.

Per file:

| File | Passed | Skipped | Named tests in it (passed) |
| --- | --- | --- | --- |
| `apps/out-for-delivery/test/adf.test.ts` | 3 | 0 |  |
| `apps/out-for-delivery/test/contrast.test.ts` | 3 | 0 | "muted ink is 7.5 to 1 or more on the card and the page, light and dark"; "no card line is set under 13px"; "a long word in a gadget title breaks inside the card" |
| `apps/out-for-delivery/test/cross-read.test.ts` | 10 | 0 |  |
| `apps/out-for-delivery/test/doc-counts.test.ts` | 2 | 0 |  |
| `apps/out-for-delivery/test/examples-saved.test.ts` | 6 | 0 | "matches the engine reading of 13 saved real answers, with a GitLab route on the registry among them" |
| `apps/out-for-delivery/test/fair-use.test.ts` | 15 | 0 |  |
| `apps/out-for-delivery/test/files-agree.test.ts` | 7 | 0 |  |
| `apps/out-for-delivery/test/gallery-titles.test.ts` | 2 | 0 |  |
| `apps/out-for-delivery/test/headline-numbers.test.ts` | 4 | 0 | "the derivation is in STUDIES.md, not in the write-up (rule 51)" |
| `apps/out-for-delivery/test/help-facts.test.ts` | 2 | 0 | "the registries it names are the five the code reads"; "the read limit is the app cap in reader.ts and GitHub's measured limit, with its record named" |
| `apps/out-for-delivery/test/home.test.tsx` | 23 | 0 | "every advice card opens with "Advice from this project's history""; "every gadget row with a verdict says "Advice:" before it"; "the open TypeScript issue reads "Likely a long wait", on the card and in the gadget"; "a fix closed as not planned still reads "Work around"" |
| `apps/out-for-delivery/test/internal-note.test.ts` | 7 | 0 |  |
| `apps/out-for-delivery/test/live-records.test.ts` | 4 | 0 | "a "Live records" table comes before the test counts"; "every file in records/ has one row: file, what it proves, day, live or saved"; "the live records come first, and MP-12 and the rate limit are among them" |
| `apps/out-for-delivery/test/manage-scopes.test.ts` | 6 | 0 |  |
| `apps/out-for-delivery/test/may-edit.test.ts` | 7 | 0 |  |
| `apps/out-for-delivery/test/names-explained.test.ts` | 12 | 0 |  |
| `apps/out-for-delivery/test/no-owner-name.test.ts` | 5 | 0 |  |
| `apps/out-for-delivery/test/one-name.test.ts` | 3 | 0 |  |
| `apps/out-for-delivery/test/panel-field.test.tsx` | 3 | 0 |  |
| `apps/out-for-delivery/test/panel-five-links.test.tsx` | 3 | 0 |  |
| `apps/out-for-delivery/test/panel-one-action.test.tsx` | 3 | 0 |  |
| `apps/out-for-delivery/test/past-the-cap.test.tsx` | 6 | 0 |  |
| `apps/out-for-delivery/test/routes-gitlab.test.ts` | 2 | 0 | "merge request 4378 (merged, no release): the record has the release rhythm"; "issue 2073 (open): the record has the odds" |
| `apps/out-for-delivery/test/rovo.test.ts` | 20 | 0 | "rule 56: an old open issue is a forecast, "Likely a long wait", the same words as the card" |
| `apps/out-for-delivery/test/screens.test.ts` | 11 | 0 |  |
| `apps/out-for-delivery/test/sweep.test.ts` | 27 | 0 |  |
| `apps/out-for-delivery/test/track-once.test.tsx` | 3 | 0 |  |
| `apps/out-for-delivery/test/tracking.test.ts` | 41 | 0 |  |
| `apps/out-for-delivery/test/write-up.test.ts` | 28 | 0 | "no study code (S1 to S8) before the Evidence table"; "rule 73: "Try it" comes before the first picture, and its steps start from "Blocked by" in a work item"; "rule 79: the problem paragraph gives the measured share, not "often", and calls the kept patch one example"; "rule 90: the problem paragraph joins "teams often wait" with "rare for one team" in one sentence"; "rule 73: the second paragraph says in plain words what a stop is and what a wake does"; "rule 70: the first line is one bold sentence that says what the app does"; "two plain paragraphs before "Try it": the problem, then who it is for; no key, no timing"; "one line under the picture says what the picture shows, with no key and no timing"; "MP-10 and MP-11 are only in the Evidence table"; "Potential Impact: the caveat sits beside 31 of 670 and about 72, and one line says what it means for one team"; "every row of the comparison table fills every cell"; "one sentence says what is new against Dependabot: it runs from a waiting work item to a release"; "the Model Context Protocol sentence says an administrator turns it on"; "OFDS-3 names both answers and no date of a read"; "the gadget says the Vite work item moves when a Vite release holds its fix"; "the quick path is 3 steps, "Blocked by" first, with no step for an administrator"; ""Also try" is a short list that points into the walk"; "rule 74 (replaces "at most 25 lines before the appendices"): JUDGES.md is under 40 lines in all"; "the walk holds no answer of one day; those are in the day table"; "an open issue's verdict reads "Likely a long wait" (rule 56), never "Work around." on a card"; "seven tools, each with a row: quote, day read, link"; "a table of what each tool says about aiohttp 13830, with the app last and the proof" |
| `packages/engines/out-for-delivery/test/gitlab.test.ts` | 13 | 0 | "merge request 4378 (merged, no release yet): the release rhythm comes from the project's GitLab releases"; "issue 2073 (open): the odds come from the project's GitLab issues of that age" |
| `packages/engines/out-for-delivery/test/links-tags.test.ts` | 17 | 0 |  |
| `packages/engines/out-for-delivery/test/record.test.ts` | 0 | 23 |  |
| `packages/engines/out-for-delivery/test/resolve.test.ts` | 35 | 0 | "aiohttp 13830: the 100 and 30 release pages answer 504 (seen live from Forge on 9 Dec 2026), the 10 release pages carry the same releases"; "the headline case: a fix merged on the 4.0 master and copied to the 3.14 line reaches the registry (aiohttp 13830 in v3.14.4)"; "a crate with the same name that does not link back to the project is not used"; "aiohttp 13830: the transcript matches the saved live reads of 9 Dec 2026"; "aiohttp 13830: the comment says the fix was copied into v3.14.4" |
| `packages/engines/out-for-delivery/test/rules.test.ts` | 31 | 0 |  |
| `packages/engines/out-for-delivery/test/words.test.ts` | 25 | 0 |  |

## Live: the self check on an ordinary project (development site, 9 Dec 2026, 10:58 AM UTC)

The development only self check made a work item in MOB with "Blocked by" and a pydantic link, flagged it, and let the
app run. Raw answer: `selftest-run-14.txt`.

| Check | Result |
| --- | --- |
| Link found in the description | 1 |
| Wake comments | 1; a second check of the same fix woke 0 and the work item still had 1 comment |
| Flag after the wake | taken off |
| Field "Upstream fix" found by search | `cf[10841] is not EMPTY` gave MOB-25; `"Upstream fix" = "On the registry"` gave MOB-25; `cf[10841] = "On the registry"` gave MOB-25 |
| Panel lozenge | On the registry (success) |
| Queue took a check | true |
| Cleaned up | MOB-25 deleted, 17551 ms in all |

## Live: one wake per fix under real concurrency (development site, 9 Dec 2026, 10:58 AM UTC)

20 writes of one new key at once on Forge storage, each one "write only if the key is not there": 1 won.
A second plain write was refused with 409 KEY_CONFLICT. Earlier runs: `lock-proof.txt`.

## Live: a wake outside the starter project (development site, 9 Dec 2026)

MOB-22 in MOB (Mobile Application), an ordinary project on the site, not the starter project: "Media import shows a wrong error when a site sends broken JSON". Raw answer, account ids removed: `live-wake-mob-22.txt`.

| Time after it was made | What Jira's change history and comments show |
| --- | --- |
| +1.4 s | Flagged: none to Impediment |
| +3.8 s | Upstream fix: none to On the registry |
| +4.3 s | Comment by Out for Delivery: the fix can be installed now, `pip install yt-dlp==2026.12.06` |
| +4.9 s | Flagged: Impediment to none |

The gadget on the same site then said: "1 fix arrived this week. 1 is waiting for a release. 1 arrived before." (`gadget-live.txt`; still 07).

## Live: the field on a project's screens from Settings (development site, 9 Dec 2026, 11:12 AM UTC)

The same two calls Settings makes, on project MOBL. Raw answer: `field-on-screens-mobl.txt`; still 08.

| Step | What the app said |
| --- | --- |
| Check | MOBL uses 2 screens. "Upstream fix" is missing from 2. |
| Add | Added "Upstream fix" to 2 screens of MOBL. Its work items show the field now. |
| Check again | "Upstream fix" is already on every screen of MOBL. |

## Real data runs of the engine

| Run | Result | File |
| --- | --- | --- |
| S4 and S7, 17 public Jira sites | 670 work items read (370 first, then a random 300 of the 1,541 left out); in 31 the fix became installable while open (about 72 of all 1,911); 11 still have no comment, median 32.4 days | `studies/S4-summary.txt`, `studies/S7-leftout-summary.txt`, `STUDIES.md` |
| S5, backtest of wait or work around | 920 verdicts judged. After Wait, 9 of 12 shipped within 30 days (14 of 83 after Not sure). After Work around on an issue open 30 days or less, 2 of 30 fixed within 30 days (48 of 170 after Not sure); on an older issue, 4 of 212 (every issue that old: 13 of 499) | `S5-summary.txt` |
| S5, held out: 280 merged fixes never used to set a rule | Wait: 99 of 124 shipped within 30 days; Not sure in slower projects: 73 of 143; too few releases: 1 of 13 | `S5-heldout-summary.txt` |
