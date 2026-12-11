<!-- Copy of docs/reports/out-for-delivery/RULES-OFF.md (made by apps/out-for-delivery/scripts/judge-files.mjs). -->
# Out for Delivery: each rule switched off

Names used here: MOB, MOBL and MP are ordinary test projects on the app's development site (a key such as MP-10 is one work item there), and OFDS is the starter project the app makes; S1 to S8 are the studies in `STUDIES.md`; "rule N" is a rule of the app in `RULES-OFF.md`, each with a test that fails when the rule is switched off.

Run: `node packages/engines/out-for-delivery/test/rules-off.mjs` on 2026-12-08. Each rule is removed by a plain text change, the engine tests run, and the rule is put back. A rule with 0 failing tests would be untested.

| Rule switched off | File | Tests that fail |
| --- | --- | --- |
| 1 not planned is never Fixed | resolve.ts | 1 |
| 2 Released needs a release that holds the commit | resolve.ts | 3 |
| 3 the first release, oldest first | resolve.ts | 12 |
| 4 no prerelease unless asked | resolve.ts | 6 |
| 5 tag to version, no guess | tags.ts | 1 |
| 6 a withdrawn version is pulled | registry.ts | 1 |
| 7 reopened goes back to Reported | resolve.ts | 1 |
| 8 a moved item is followed | resolve.ts | 2 |
| 10 a failed read keeps the last good read | resolve.ts | 1 |
| 11 too few releases to tell | rhythm.ts | 1 |
| 11 too few cases to tell | rhythm.ts | 2 |
| 12 one fix wakes once | wake.ts | 1 |
| 13 a done work item is never moved | wake.ts | 1 |
| 14 see also does not wake | links.ts | 1 (after the test "the nearest phrase decides" was added) |
| 15 a version not in the record is refused | checker.ts | 1 |
| 16 presentation view scrubs names | words.ts | 1 |
| 17 checks stop at the monthly cap | schedule.ts | 1 |
| 18 dead wait is zero on the same day | rhythm.ts | 2 |
| 19 a 304 gives back the saved body | read.ts | 1 |
| 21 closed with no change is not traced | resolve.ts | 1 |
| 22 one read per upstream item | schedule.ts | 1 (after the switch off was made a real one: keys repeated) |

## The app's rules (Phase B, `apps/out-for-delivery/test`)

Each line is one rule in `server/tracking.ts` or `server/rovo.ts` changed to do nothing, then the app tests run, then
the file put back. Run on 8 Dec 2026.

| Rule switched off | Test that failed |
| --- | --- |
| The claim before a wake (rule 12) | the wake > rule 12: two runs of the scheduler make one comment and one move |
| Track as the person, not the app (rule 13) | rule 13 > a person who cannot see the work item cannot track on it |
| A done work item is never moved (rule 13) | rule 13 > a work item that is already done is woken but never moved |
| One read per check (rule 22) | rule 22 > tracked from five work items, it is read once and each work item is woken once |
| A failed read wakes nothing (rule 10) | the wake > rule 10: a failed read changes no stop and wakes nothing |
| Private link refusal (rule 9) | rule 9 > a private or missing link is refused in plain words, never an error |
| The note check before posting (rule 15) | post_tracking_note > a later version than the record holds is refused; a stop the record does not hold is refused |

The first run of the rule 9 line passed with the rule off: the fake's error text was the same as the refusal. The fake
now says "The host answered 404", and the test fails with the rule off.

## Added in Phase C (8 Dec 2026)

| Rule switched off | Test that failed |
| --- | --- |
| A stored account id joins the weekly report list (security rule 4), for a link found in text | rule 4 > the author of a link found in text, and a person who tracks, are both remembered; the app is not |
| A check stopped at its compare limit does not claim "not in a release yet" (no proof, no claim) | no proof, no claim > a check that stops at its compare limit does not say "not in a release yet" (shown failing before the fix) |
| A project with no npm or PyPI package wakes at Released | the wake > a project with no npm or PyPI package (Go, Rust, Java) wakes at Released, since no registry stop can come |
| The wake claim is one atomic write | rule 12 under real concurrency: one comment per fix > 20 checks of the same arrived fix at once (fails with the old read then write lock) |

## Added on 9 Dec 2026, for "wait or work around" and the gadget

Run with `ONLY=23,24 node packages/engines/out-for-delivery/test/rules-off.mjs`. The first run of rule 23 failed no
test: nothing checked the "Not sure" answer. The test "when issues that old are often fixed soon, it does not say Work
around" was written, and it fails with the rule off.

| Rule switched off | File | Tests that fail |
| --- | --- | --- |
| 23 work around only when a fix soon is unlikely (under 10 in 100) | words.ts | 1 |
| 24 the gadget week is 7 days | words.ts | 1 |

## Added on 9 Dec 2026, from the backtest (study S5)

Run with `ONLY=25` and `ONLY=26 node packages/engines/out-for-delivery/test/rules-off.mjs`. Both tests were written
before the code and failed first.

| Rule switched off | File | Tests that fail |
| --- | --- | --- |
| 25 the backtest sees only what was known that day (later stops taken away) | history.ts | 1 |
| 26 "Wait" only with a known release rhythm (at least 4 release days) | words.ts | 2 |

Rule 26 first had a second limit, "not more than two usual gaps late". The held-out test (study S5, `STUDIES.md`)
showed it did not hold on new cases, so it was taken out on 9 Dec 2026, and its test now checks that a late release
still says "Wait" and says how late.

## Added on 9 Dec 2026, round 15

Rule 27 with `ONLY=27 node packages/engines/out-for-delivery/test/rules-off.mjs`. Rule 28 is in the app: the check in
`apps/out-for-delivery/server/screens.ts` was changed to `if (false)` by hand, `npx vitest run
apps/out-for-delivery/test/screens.test.ts` gave 1 failed, 6 passed, and the file was put back (7 passed). Both tests
were written before the code and failed first.

| Rule switched off | File | Tests that fail |
| --- | --- | --- |
| 27 a security advisory's fix is never dated after its fixed version reached the registry | resolve.ts | 1 |
| 28 Settings adds the field only to the screens the administrator was shown; if they changed, nothing is added | screens.ts | 1 |
| 29 "Wait" says it is not a promise, with the share that shipped in the backtest (`ONLY=29`) | words.ts | 1 |
| 30 "Wait" only for a project that releases about every 10 days or more often (`ONLY=30`) | words.ts | 1 |
| 31 "Work around" on an issue open over 30 days says that age alone tells (`ONLY=31`) | words.ts | 1 |
| 32 Presentation view keeps only the version of an install line, never "install the project==" (`ONLY=32`) | words.ts | 1 |
| 33 the panel tells only an admin that "Upstream fix" is missing (switched off by hand in `apps/out-for-delivery/server/screens.ts`: `if (!o.admin \|\| o.teamManaged)` made `if (o.teamManaged)`, then `screens.test.ts` run) | screens.ts | 1 |
| 34 the wake comment puts each stop on its own list line (`ONLY=34`) | wake.ts | 1 |
| 35 Work around says it is advice from past cases (`ONLY=35`) | words.ts | 2 |
| 36 GitLab issues and merge requests follow the four stops (`ONLY=36`) | resolve.ts | 5 |
| 37 the first screen starts with one "Track your first fix" box, and the gadget on a fresh install shows the examples (switched off by hand: in `apps/out-for-delivery/static/ui/src/App.tsx` the box's condition made `false`, then in `Gadget.tsx` the examples made empty, each time `home.test.tsx` run) | App.tsx, Gadget.tsx | 1 each |
| 38 no judge file names the owner (switched off by hand: the old `records/live-wake-mob-22.txt` with the name put back, `no-owner-name.test.ts` run) | the judge files | 1 |
| 38b no picture a judge sees names the owner (switched off by hand: the old `listing/highlight-1.png` from commit 185b78a8, white @mention on blue, given to `scripts/picture-name-check.py`; the first one-pass reader had missed it) | the old listing picture | 1 |
| 39 the manage scopes are reached only from the four admin places (switched off by hand: `requireAdmin` in `fieldScreens` and `addFieldToScreens` made a comment, `manage-scopes.test.ts` run; a new resolver that creates a project is also caught by the test's own case) | index.ts | 1 |
| 40 a GitHub security advisory page reads as the advisory (seen failing before the code: `links-tags.test.ts`, then `examples-saved.test.ts` with three examples) | links.ts, examples-list.ts | 1 each |
| 41 the advice card is one verdict and one reason, the rest behind "Why" (seen failing on the old card: `home.test.tsx`) | advice.ts, App.tsx | 3 |
| 42 a first path for someone who is not an administrator (seen failing before the line: `home.test.tsx`) | App.tsx | 1 |
| 43 the wake lists the workaround noted on the work item (seen failing before the code: `tracking.test.ts`) | wake.ts, tracking.ts | 2 |
| 44 every test count a judge reads is the last fresh run (seen failing on "164 tests" in `devpost.md`: `doc-counts.test.ts`) | the judge files | 1 |
| 45 an advisory card explains its dates: "Advisory published", the fixed version, and how many days the fix came first (seen failing before the code: `words.test.ts`) | words.ts | 1 |
| 46 one main button and one label: the only primary button on the first screen reads "Track your first fix", no example card has its own "Track" button, and the write-up, JUDGES.md and help.md use that label (seen failing before the change: `home.test.tsx`) | App.tsx, the judge files | 3 |
| 47 no placeholder is cut off: every placeholder is 36 characters or fewer (seen failing on "Paste a public issue or pull request link": `home.test.tsx`) | App.tsx, Panel.tsx | 1 |
| 48 an administrator adds the field from the work item's panel in one click, with the same two administrator resolvers (seen failing before the button: `panel-field.test.tsx`) | Panel.tsx | 3 |
| 49 one set of study numbers: 670, 31, about 72, 11 silent, median 32.4 days, worked out from the rows; no judge file gives an S4-only figure (seen failing on the old write-up and TEST-RUN.md: `headline-numbers.test.ts`) | headline.mjs, the judge files | 2 |
| 50 the verdict says first that it is advice from the project's history, on the card and in the gadget (seen failing on "Wait or work around?": `home.test.tsx`) | App.tsx, Gadget.tsx | 2 |
| 51 (its opening part replaced by rule 59) no study code comes before the Evidence table, and Potential Impact keeps three numbers; the derivation is in STUDIES.md (seen failing on the counterfactual opening: `write-up.test.ts`, `headline-numbers.test.ts`) | the judge files | 4 |
| 52 the comparison table has no empty cell, and Innovation says what is new against Dependabot (seen failing on the empty Public Issues Status Checker row: `write-up.test.ts`) | devpost.md | 2 |
| 53 the coding agent sentence names the administrator step for outside tools (seen failing before the words: `write-up.test.ts`) | devpost.md | 1 |
| 54 the judge guide's OFDS-3 and gadget answers hold on any day (now in its Appendix E, rule 61) (seen failing on "On 9 Dec 2026 that was": `write-up.test.ts`) | JUDGES.md | 3 |
| 55 the small grey lines are easy to read: muted ink 7.5 to 1 or more on the card and the page in light and dark, no card line under 13px, and a long word in a gadget title breaks inside the card (seen failing on 6.37 to 1, 12px, and still 21's title running out of its card: `contrast.test.ts`) | styles.css | 3 |
| 56 an open issue's age based verdict is shown as a forecast, "Likely a long wait", in the neutral colour, on the card, the gadget and Rovo; "Work around" stays only where the fix was closed as not planned or its release withdrawn (seen failing on "Work around.": `home.test.tsx`, `rovo.test.ts`) | words.ts, App.tsx, Gadget.tsx, rovo.ts | 3 |
| 57 the advice reads a gitlab.com project's own history: its releases, or its tags when it has no GitLab releases, and its issues (seen failing on "read for GitHub projects only": `gitlab.test.ts`, `routes-gitlab.test.ts`) | history.ts, routes.ts | 4 |
| 58 help.md says what the code does: the five registries of the fourth stop, and the read limit as the app's cap beside GitHub's limit measured from Forge (seen failing on "npm or PyPI" and "About 1,200": `help-facts.test.ts`) | help.md | 2 |
| 59 the write-up opens with the problem and who it is for, then the wake picture with one line under it; MP-10 and MP-11 are in Evidence only; Potential Impact puts its caveat beside 31 of 670 and about 72 and says what it means for one team (seen failing on the round 25 opening: `write-up.test.ts`) | devpost.md | 4 |
| 60 every row of the comparison table has its own line in SOURCES.md with a quote, the day it was read and a link (seen failing before the lines: `write-up.test.ts`) | SOURCES.md | 1 |
| 61 the judge guide's main path is 3 steps with "Blocked by" and no administrator step, then a short "Also try" list; answers that change with the day are in Appendix E (seen failing on the 5 step quick path: `write-up.test.ts`) | JUDGES.md | 5 |
| 62 the top of TEST-RUN.md names every record in records/, with what it proves, its day and whether it was live, live ones first (seen failing before the table: `live-records.test.ts`) | test-run.mjs | 3 |
| 63 the first screen tells everyone the one next step, "Blocked by" and a public link in any work item, with one primary button; the administrator tools are folded under "For Jira administrators" (seen failing on the round 27 screen: `home.test.tsx`) | App.tsx, styles.css | 2 |
| 64 the judge files agree: the line under the first picture says what still 00 shows, the lock claim says which run was live and which used a stand-in store, PROOFS.md says its sections are records of their own day, help.md names every outside address in the manifest, the gadget caption says why filelock reached PyPI before its advisory, and SOURCES.md has the last test count (seen failing on the round 27 files: `files-agree.test.ts`, `doc-counts.test.ts`) | devpost.md, PROOFS.md, help.md, SOURCES.md, gallery-shots.mjs | 6 |
| 65 a judge file that uses a test work item key, a study code or "rule N" explains them once, in one "Names used here:" line before the first use (seen failing on 9 files: `names-explained.test.ts`) | the judge files, test-run.mjs | 11 |
| 66 Innovation shows the headline case side by side: what each tool tells you about aiohttp pull request 13830, then what the app proves (seen failing before the table: `write-up.test.ts`) | devpost.md, SOURCES.md | 1 |
| 67 Design leads with the panel inside the work item, the live capture first, and shows the refused link and the failed read (seen failing on the round 27 section: `write-up.test.ts`) | devpost.md | 2 |
| 68 a Maven project whose plain artifact name stopped long ago is read through its artifact that has the release ("-core", "-bom", "-api", "-parent"), so the route does not wait on a dead name (seen failing on kroxylicious 5289, found by the replay of the 11 silent cases: `resolve.test.ts`) | registry.ts | 1 |
| 69 a release list GitHub cannot send in time (502 to 504 on 100 releases a page, seen live on aiohttp on 9 Dec 2026) is read again 30, then 10, releases a page (from Forge the 30 page also answered 504), for the route and for the release rhythm (seen failing on the saved aiohttp case with the 100 and 30 release pages set to 504: `resolve.test.ts`) | resolve.ts, history.ts | 1 |
| 70 the write-up's first line is one bold sentence that says what the app does, before the problem and who it is for (seen failing before the line: `write-up.test.ts`) | devpost.md | 1 |
| 71 every judge text calls the panel "Out for Delivery" and the field "the "Upstream fix" field"; the panel title in the manifest is "Out for Delivery" (seen failing before the change: `one-name.test.ts`) | manifest.yml, devpost.md, help.md, JUDGES.md | 1 |
| 72 the panel has one main action in each state: Track with nothing tracked, "Track" when a fix only shows, another link folded under "Track another link" (seen failing before the change: `panel-one-action.test.tsx`) | Panel.tsx | 3 |
| 73 "Try it" comes before the first picture of the write-up, and its second paragraph says what a stop and a wake are in plain words (seen failing before the change: `write-up.test.ts`) | devpost.md | 2 |
| 74 JUDGES.md is the quick path and one table of the answers that change with the day; the rest is in JUDGES-MORE.md (seen failing before the change: `write-up.test.ts`) | JUDGES.md | 2 |
| 75 beside "Likely a long wait" the card says the backtest found it no better than the plain rule "open over 30 days" (seen failing before the change: `home.test.tsx`) | App.tsx | 1 |
| 76 an advisory card's registry stop says how many days before the advisory the fixed version was out, since its date reads after the advisory's (seen failing before the change: `words.test.ts`) | words.ts | 1 |
| 77 the comparison table has 11 rows, each with a dated quote from the vendor's own page: Exalate, Unito, the Jira automation incoming webhook and Dependabot alerts added (seen failing before the rows: `write-up.test.ts`) | devpost.md, SOURCES.md | 1 |
| 78 the wake comment says when the fix was merged on another branch and copied into the release (seen failing before the change: `resolve.test.ts`) | wake.ts | 1 |
| 79 the write-up's problem paragraph gives the measured share (31 of 670, 11 silent) in place of "often", and calls the kept patch one example (seen failing before the change: `write-up.test.ts`) | devpost.md | 1 |
| 80 after tracking on the app page, only the confirmation shows under the card: no form, no greyed button (seen failing before the change: `track-once.test.tsx`) | App.tsx | 2 |
| 81 the track action has one name, "Track", on every screen, in the engine's words and in every judge text (seen failing before the change: `track-once.test.tsx`) | App.tsx, Panel.tsx, wake.ts, judge texts | 1 |
| 82 step 1 of "Try it" and the judge guide's quick path say the install link is in the Devpost "Try it out" field (seen failing before the change: `write-up.test.ts`) | devpost.md, JUDGES.md | 1 |
| 83 the Innovation text says the open issue advice is no better than the plain rule (95.7 against 96.8 in 100, from the S8 file) and that the release copy is the new part (seen failing before the change: `write-up.test.ts`) | devpost.md | 1 |
| 84 every folder in skills/ is a Rovo skill the manifest declares, and every declared skill has its folder (seen failing before the undeclared folder was removed: `rovo.test.ts`) | skills/, manifest.yml | 1 |
| 85 the first screen's sentence names its button: "Or make a starter project:" when there is no live link (seen failing before the change: `home.test.tsx`) | App.tsx | 1 |
| 86 the judge texts name only skill folders the app has (seen failing before the change: `rovo.test.ts`) | JUDGES-MORE.md | 1 |
| 87 gallery 07's title says what the gadget shows: 2 fixes ready to install, 2 still waiting (seen failing before the change: `gallery-titles.test.ts`) | gallery-shots.mjs | 1 |
| 88 a wrong number in a public project is "Not found ... Check the number.", and a link to a project that is not public stays "Only public links can be tracked." (seen failing before the change: `resolve.test.ts`, `rovo.test.ts`, `gallery-titles.test.ts`) | resolve.ts, slim.ts, rovo.ts, tracking.ts | 5 |
| 89 the where_is_the_fix result has a "copied" field when the fix was copied into a release on another line, and the agent is told to say it (seen failing before the change: `rovo.test.ts`) | rovo.ts, manifest.yml | 1 |
| 90 the opening joins "common across many teams" with "rare for any one team: 24 of the 170 projects" in one sentence (seen failing before the change: `write-up.test.ts`) | devpost.md | 1 |
| 91 the manifest has the app.rovo block under app: with tag fixwatch, its description and four keywords (seen failing before the change: `rovo.test.ts`) | manifest.yml | 1 |
| 92 the production checks of the copied aiohttp fix are on file: stills 26 and 27, their records, SOURCES and Evidence rows, each saying "copied into v3.14.4" (seen failing before the change: `live-records.test.ts`) | records, SOURCES.md, devpost.md | 1 |
| 93 the sweep runs every hour; with 0 trackers it makes one storage read and stops; with work it is charged to the meter, reads the records together, queues nothing past the cap, and queues a read due within 15 minutes with its delay (7 minutes gives 420 s), so the 5 minute reads after a release go on; no five minute line stands as proof of the current build (seen failing before the change: `sweep.test.ts`, 7 of 11, `red-run-93.txt`) | server/sweep.ts, schedule.ts, manifest.yml, PROOFS.md | 7 |
| 94 a site never runs far past its cap: check-fn stops at 30 s, so a check costs at most 7.5 GB s; the sweep sets 7.5 aside for each check it queues and queues no more than the meter has left; past the cap it reads no record; a queued check reads the meter before any outside call and gives back what was set aside when it is turned away; a chained read sets 7.5 aside too; the meter adds each charge with a set that returns the old value, so two charges at once both count (seen failing before the change: `sweep.test.ts`, 7 of 7, `red-run-94.txt`; `packages/kit/test/meter.test.ts`, kept 3 of 3 + 5) | server/sweep.ts, server/index.ts, manifest.yml, packages/kit/src/meter.ts | 8 |
| 95 past the monthly cap, screens, the panel, the glance, Rovo and events make no new outside read: one gate in `refresh`, which every outside read of the server passes through, reads the site meter; a link read before gives its last good read with its time and the one line "Monthly fair use reached. New reads resume next month.", a link never read is refused with it; a sweep check skips this gate, because it read the meter itself with 7.5 set aside. Atlassian drops a work item change that touches neither the summary nor the description before the app runs (one trigger key, `onError: RECEIVE_AND_LOG`). Help, the write-up and the judge guide say what happens (seen failing before the change: `red-run-95.txt`, 8 of 8; `red-run-95-filter.txt`, 3 filter tests and 3 doc tests) | server/routes.ts, server/index.ts, manifest.yml, packages/engines/out-for-delivery/src/schedule.ts, static/ui/src/App.tsx, help.md, devpost.md, JUDGES-MORE.md | 15 |

A full re-run on 9 Dec 2026, after rules 30 and 31, gave at least 1 failing test for every rule above. `wake.ts` now has Windows line ends, so the script matches the text to switch off with the same line ends.
