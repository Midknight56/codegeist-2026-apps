# Out for Delivery: the test run

Names used here: MOB, MOBL and MP are ordinary test projects on the app's development site (a key such as MP-10 is one work item there), and OFDS is the starter project the app makes; S1 to S8 are the studies in `STUDIES.md`; "rule N" is a rule of the app in `RULES-OFF.md`, each with a test that fails when the rule is switched off.

Run on 10 Dec 2026 (UTC) from the repository root:

```
npx vitest run packages/engines/out-for-delivery apps/out-for-delivery
```

**412 tests: 389 passed, 0 failed, 23 skipped.** The 23 skipped are the recorder, which reads live public data and
saves it as test cases; it runs only when asked (`RECORD=1`).

| Test file | Tests | Passed | What it covers |
| --- | --- | --- | --- |
| `packages/engines/out-for-delivery/test/rules.test.ts` | 31 | 31 | The wake comment puts each stop and its date on its own list line (rule 34); The backtest seeing only what was known on its day (rule 25), the wake (once per fix, never before its stop, never for a pulled release, at Released when no registry stop can come), reopen, will not be fixed, release rhythm, wait or work around odds, dead wait days, the note check, the check plan and its read budget |
| `packages/engines/out-for-delivery/test/resolve.test.ts` | 35 | 35 | A security advisory followed through OSV to its first fixed version, never dated after it reached the registry (rule 27); the four stops on saved real answers from real projects (trimesh, pydantic, rails, vite and others), and the registry stop for a Go module (cobra), a crate (clap) and a Maven artifact (mockito), with a crate of the same name from another project refused: a fix by commit, by pull request, copied to a release branch, a prerelease, a withdrawn version, a renamed project, a private link, a failed read keeping the last stop, no claim past the check limit; the headline case: aiohttp 13830, merged on the 4.0 master and copied to the 3.14 line, reaches aiohttp 3.14.4 on PyPI through the release notes, and its recorded run matches `records/aiohttp-13830-transcript.txt` |
| `packages/engines/out-for-delivery/test/links-tags.test.ts` | 17 | 17 | A GitHub security advisory page reads as the advisory (rule 40); finding links in text and Jira rich text, which words start a wake, release tag names to versions |
| `packages/engines/out-for-delivery/test/words.test.ts` | 25 | 25 | An advisory card says when the advisory was published, the fixed version, and how many days the fix came first (rule 45); "Work around" says it is advice from past cases (rule 35); Presentation view keeps only the version of an install line (rule 32); "Wait" only for a project that releases about every 10 days or more often, else "Not sure" with the share that shipped (rule 30); "Work around" on an old issue says age alone tells (rule 31); "Wait" says it is not a promise (rule 29); "Not sure" in place of "Wait" for a fix in a project with too few releases, and "Wait" with how late for a late release (rule 26), the words on the cards, the summary line, Presentation view hiding project and vendor names, the "wait or work around" answer, the gadget's three groups |
| `packages/engines/out-for-delivery/test/gitlab.test.ts` | 13 | 13 | GitLab issues, work items and merge requests on gitlab.com: the links, the four stops on ASE issue 2056 (merge request 4325, tag 3.30.0, ase 3.30.0 on PyPI), a merge not in a tag yet, an open issue, early tags skipped, no guess when no merge request closed it, and Presentation view (rule 36) |
| `packages/engines/out-for-delivery/test/record.test.ts` | 23 | 0 | The recorder (skipped unless asked) |
| `apps/out-for-delivery/test/tracking.test.ts` | 41 | 41 | The wake lists the workaround noted on the work item (rule 43); tracking on a work item as the person, refusals, the wake with comment, flag and move, one comment when 20 checks of one fix run at once, a deleted work item forgotten, one read for five work items, untrack, the field, links found in text, every stored account reported |
| `apps/out-for-delivery/test/may-edit.test.ts` | 7 | 7 | Before a person tracks, stops or wakes, and before a written link counts, Jira is asked whether that person may edit the work item; no clear yes is a no |
| `apps/out-for-delivery/test/internal-note.test.ts` | 7 | 7 | On a service project the wake is an internal note and quotes only comments the customer sees; a note Jira did not keep internal is removed |
| `apps/out-for-delivery/test/panel-five-links.test.tsx` | 3 | 3 | At 5 tracked links the panel says so and offers no box for a sixth |
| `apps/out-for-delivery/test/rovo.test.ts` | 20 | 20 | The agent's 8 actions and their refusals, the note check before posting |
| `apps/out-for-delivery/test/screens.test.ts` | 11 | 11 | The panel tells an admin when "Upstream fix" is missing from the project, and never tells or reads for a person who is not an admin (rule 33); The field on any project from Settings: the list of screens, the add, and nothing added when the screens changed (rule 28); the "Upstream fix" field on the starter project's own screens: each screen once, a second run adds nothing, a scheme shared with another project or a screen not named for the project is not touched |
| `apps/out-for-delivery/test/adf.test.ts` | 3 | 3 | The wake comment in Jira: the dates as one list, the install line as code, the mention and the links kept |
| `apps/out-for-delivery/test/examples-saved.test.ts` | 6 | 6 | The saved copy of the four live examples, a security advisory among them, matches the engine and the first screen (rule 40); the one on the way is a clean "Wait"; the saved copy behind the comparison still (a backport, a merged fix in no release); the comparison picture is aiohttp 13830 beside rails 58875; the busy gadget picture is the engine reading of 13 saved real answers |
| `apps/out-for-delivery/test/home.test.tsx` | 23 | 23 | The advice card is one verdict and one reason, the rest behind "Why" (rule 41); a first path for someone who is not an administrator (rule 42); the first screen: with nothing tracked, one "Track your first fix" box with one primary action above the examples, the starter project and field hint below; tracked work items first; the gadget on a fresh install shows the examples (rule 37); one main button, "Track your first fix", and no other "Track" button, the same label in the judge files (rule 46); every placeholder fits (rule 47); every advice card opens with "Advice from this project's history", and every gadget row says "Advice:" (rule 50) |
| `apps/out-for-delivery/test/panel-field.test.tsx` | 3 | 3 | An administrator adds the field from the panel in one click, through the two administrator resolvers only (rule 48) |
| `apps/out-for-delivery/test/headline-numbers.test.ts` | 4 | 4 | One set of study numbers, worked out from the rows of S4 and S7; the derivation is in STUDIES.md; no S4-only figure in a judge file (rule 49) |
| `apps/out-for-delivery/test/write-up.test.ts` | 28 | 28 | The write-up opens with the problem and who it is for, then the wake picture, after one bold line (rules 59, 70); Design leads with the panel and shows the refused link and the failed read (rule 67); the aiohttp case side by side (rule 66); no study code before the Evidence table; each comparison row has a dated quote in SOURCES (rule 60); "Try it" comes before the first picture and stop and wake are said in plain words (rule 73); JUDGES.md is the quick path and one table of the answers that change with the day (rules 54, 61, 74); 11 comparison rows, each with a dated quote (rules 60, 77) |
| `apps/out-for-delivery/test/manage-scopes.test.ts` | 6 | 6 | The two manage scopes are reached only from the starter project, the panel hint for admins and Settings, each behind an administrator check; a new path fails the test (rule 39) |
| `apps/out-for-delivery/test/no-owner-name.test.ts` | 4 | 4 | No text file a judge reads names the owner (a contact address is allowed), and no still, gallery or listing picture does: the picture check reads each four ways, one inverted, and must find the name in the old listing picture from git (rule 38) |
| `apps/out-for-delivery/test/doc-counts.test.ts` | 2 | 2 | Every test count in a judge file is the last fresh run in `TEST-RUN.md` (rule 44) |
| `apps/out-for-delivery/test/contrast.test.ts` | 3 | 3 | The small grey lines are easy to read: muted ink 7.5 to 1 or more, no card line under 13px, a long word in a gadget title breaks inside the card (rule 55) |
| `apps/out-for-delivery/test/routes-gitlab.test.ts` | 2 | 2 | The stored record of a gitlab.com fix holds its project's history: release rhythm for a merged fix, odds for an open issue (rule 57) |
| `apps/out-for-delivery/test/help-facts.test.ts` | 2 | 2 | help.md matches the code: the five registries of the fourth stop, and the read limit beside GitHub's limit measured from Forge (rule 58) |
| `apps/out-for-delivery/test/live-records.test.ts` | 4 | 4 | The top of TEST-RUN.md names every record in records/: the file, what it proves, the day and whether it was live; live ones first (rule 62) |
| `apps/out-for-delivery/test/files-agree.test.ts` | 7 | 7 | The judge files agree: the line under the first picture, the lock claim, old proof sections marked as of their day, every outside address in help.md, the filelock caption, and two screen texts built at run time (rule 64) |
| `apps/out-for-delivery/test/names-explained.test.ts` | 12 | 12 | Each judge file that uses a test work item key, a study code or "rule N" explains them in one "Names used here:" line before the first use (rule 65) |
| `apps/out-for-delivery/test/one-name.test.ts` | 3 | 3 | Every judge text calls the panel "Out for Delivery" and the field "the Upstream fix field" (rule 71) |
| `apps/out-for-delivery/test/panel-one-action.test.tsx` | 3 | 3 | The panel has one main action in each state: Track when nothing is tracked, "Track" when a fix only shows, and another link folded under "Track another link" (rule 72) |
| `apps/out-for-delivery/test/track-once.test.tsx` | 3 | 3 | After tracking on the app page only the confirmation shows (rule 80); the track action has one name, "Track", everywhere (rule 81) |
| `apps/out-for-delivery/test/gallery-titles.test.ts` | 2 | 2 | Each gallery title says what its picture shows: gallery 07 is the gadget with 2 fixes ready and 2 waiting (rule 87); gallery 10 shows the not found message for a wrong number (rule 88) |
| `apps/out-for-delivery/test/sweep.test.ts` | 27 | 27 | The sweep runs every hour: with 0 trackers one storage read and out; with work charged to the meter, records read together, nothing queued past the cap, a read due within 15 minutes queued with its delay so the 5 minute reads after a release go on; no five minute line stands as proof of the current build (rule 93). A check costs at most 7.5 GB s; the sweep sets that aside for each check and queues no more than the meter has left; a queued check reads the meter before any outside call; two charges at once both count (rule 94) |
| `apps/out-for-delivery/test/fair-use.test.ts` | 15 | 15 | Past the monthly cap the page, the panel, Rovo and events make 0 outside calls and show the last good read with its time and one line; under the cap nothing changes; a sweep check is not stopped twice; Atlassian drops work item changes that touch neither the summary nor the description; help, the write-up and the judge guide say what happens (rule 95) |
| `apps/out-for-delivery/test/past-the-cap.test.tsx` | 6 | 6 | The real server with the month's count used up: the panel, the gadget and the Rovo actions say the one line, and nothing reads outside |
| `apps/out-for-delivery/test/cross-read.test.ts` | 10 | 10 | Texts that a second reader found saying more or other than the code: the free tier, refused links, the flag, the outside hosts, code lines, the agent's skill |

## Each rule fails when switched off

Each rule was changed to do nothing, the tests were run, and the file was put back. At least one test failed every
time. The list is in `RULES-OFF.md` in this folder.

One such run, with rule 23 off (`words.ts` says "Work around" whatever the counts), on 9 Dec 2026:

```
 ❯ packages/engines/out-for-delivery/test/words.test.ts (16 tests | 1 failed) 39ms
   × wait or work around, on the card (rule 11) > when issues that old are often fixed soon, it does not say Work around (10 in 100 or more) 4ms
     → expected 'Work around' to be 'Not sure' // Object.is equality
 FAIL  packages/engines/out-for-delivery/test/words.test.ts > wait or work around, on the card (rule 11) > when issues that old are often fixed soon, it does not say Work around (10 in 100 or more)
AssertionError: expected 'Work around' to be 'Not sure' // Object.is equality
Expected: "Not sure"
Received: "Work around"
 Test Files  1 failed (1)
      Tests  1 failed | 15 passed (16)
```

With the rule back: `Tests  16 passed (16)`.

## Live checks on a real Jira site

The same code was run inside Forge on a development site: a work item made, a link found in its text, the wake
comment posted once, the flag taken off, the field found by search, the queue consumer run, the starter project made
and removed. The results are in `PROOFS.md`, `records/selftest-phase-b.txt` and `records/selftest-phase-c.txt` in this folder.

## Release check

`tools/check-release.sh out-for-delivery`: ok (no test trigger in the manifest, no secret in the app's files).
