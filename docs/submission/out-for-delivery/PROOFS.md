<!-- Copy of docs/reports/out-for-delivery/PROOFS.md (made by apps/out-for-delivery/scripts/judge-files.mjs). -->
# Out for Delivery: proofs

Names used here: MOB, MOBL and MP are ordinary test projects on the app's development site (a key such as MP-10 is one work item there), and OFDS is the starter project the app makes; S1 to S8 are the studies in `STUDIES.md`; "rule N" is a rule of the app in `RULES-OFF.md`, each with a test that fails when the rule is switched off.

Each section below is a record of its own day, kept as it was written. Later rounds changed some things, so an older
section can differ from the app now: the starter project makes 4 work items (early sections say 3), and an open issue
that is seldom fixed soon now reads "Likely a long wait" (sections before round 26 say "Work around"). The current
state is in `TEST-RUN.md` and the write-up.

Run on 8 Dec 2026 from inside a Forge function of the app itself (development, installed on
one-atlas-jxyk.atlassian.net). The proof is `apps/out-for-delivery/server/proof.ts`, behind a web trigger that refuses
any call without the secret header (BUILD.md security rule 1). Raw answer: `proof-raw-1.json` in this folder.

## The command

```bash
cd apps/out-for-delivery
../../tools/forge.sh deploy --non-interactive -e development
../../tools/forge.sh install --non-interactive --site one-atlas-jxyk.atlassian.net --product jira -e development --confirm-scopes
../../tools/forge.sh webtrigger create -f proof -s one-atlas-jxyk.atlassian.net -p Jira -e development   # URL kept in the scratchpad
curl -s -o /dev/null -w "no key: %{http_code}\n" -X POST "$URL"                # -> no key: 403
curl -s -m 120 -X POST -H "x-selfcheck-key: $SECRET" "$URL"                    # -> proof-raw-1.json
```

## Results

| # | Question | Answer from Forge | Pass |
| --- | --- | --- | --- |
| Q1 | A Forge function reads `api.github.com` | `GET /repos/mikedh/trimesh/issues/2488` -> 200 in 652 ms, `state: closed`, `state_reason: completed`, an ETag. No credentials: `x-ratelimit-limit: 60`. The repeat with `If-None-Match` -> **304** | Yes, with no key. See the limit note |
| Q2a | The compare call finds the first release that holds a merged change | `libsdl-org/SDL#10202` merged 16 Jul 2024, commit `723c1cc5b3`. `compare/release-2.32.4...sha` -> `diverged` (another branch). `compare/release-3.2.10...sha` -> `behind` (holds it) | Yes. See the paging note |
| Q2b | A merged fix that the newest release does not hold | `rails/rails#58875` merged 25 Sep 2026. Newest release `v8.1.4.1`. `compare/v8.1.4.1...sha` -> `diverged`, `ahead_by: 3637`: not held | Yes |
| Q2c | An issue closed by a commit | `mikedh/trimesh#2488` timeline: `closed` event with `commit_id ef164d5f72`, 7 Dec 2025. Two merged pull requests cross reference it (2490, 2491). `compare/4.10.1...ef164d5f72` -> `behind`: first release `4.10.1`, 7 Dec 2025 | Yes |
| Q8 | Registry and data reads with no key | npm `registry.npmjs.org/react` -> 200, latest `19.3.1`, publish time `2026-10-14T16:47:15Z`. PyPI `pypi.org/pypi/trimesh/json` -> 200, `5.2.2`, uploaded `2026-11-22`, `yanked: false`. deps.dev `v3/projects/github.com%2Fmikedh%2Ftrimesh` -> 200. OSV `v1/query` lodash 4.17.20 -> 200, 4 advisories | Yes |
| | The whole run | 13.4 s, 15 outside reads | |

Q3 to Q7 (lozenge, custom field search, comment and flag as the app, queue fan out, graph connector) are Jira side
proofs. They are proved in phase A and B as each module is built, with their receipts added here.

## What the proof changed in the plan

1. **The GitHub limit with no key is 60 an hour, per Forge address.** The counter read 56, then 57, then 57 with
   `used: 3` at the end of a run of 13 GitHub reads. So Forge sends from more than one address, and each address
   has its own count that every Forge app on it shares. It works today. It is not safe for judging alone. So the
   code: (a) uses the OAuth app keys when the lead sets `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` (5,000 an hour
   for the app, GitHub's rate limit page); (b) sends `If-None-Match` with every saved ETag; (c) reads each upstream
   item once per check for every work item that tracks it; (d) caps reads per install per hour; (e) on 403 or 429
   keeps the last good read and shows its time. Never a blank screen.
2. **The first release must be found by paging back to the merge date.** SDL's newest 30 releases include 2.x
   patch releases made on another branch after the merge, and no 3.2.0. A list of only the newest 30 named
   `release-3.2.10` as the first holder; the true first holder may be older. The engine pages the release list until
   a release is older than the merge, then checks them oldest first, and treats `diverged` as "not held".
3. **"diverged" is the usual answer for "not held"** when a project releases from branches (rails). Only `behind` and
   `identical` mean held. Anything else, or a failed compare, is not a claim.

## Not proved

- Whether a 304 with no key is free. GitHub's best practice page says a 304 is free "when authorized". The counter
  moved between addresses, so this run cannot tell. With the OAuth keys it is free by GitHub's own words.
- ~~The OAuth app keys themselves~~: set by the lead on 8 Dec 2026 as encrypted development variables. Proved in Phase B
  below: the page reads `{"cap":1200,"keys":true}` from inside Forge (it read cap 40, keys false before).

## Phase B proofs (8 Dec 2026, about 3:50 PM Jamaica time, development on one-atlas-jxyk)

The self check is a dev only web trigger (`?what=selftest&project=MOB`, secret in a header). It makes one work item
whose text says "Blocked by https://github.com/pydantic/pydantic/issues/13993", flags it, and runs the real app code on
it as the app. Then it deletes the work item. Raw answer: `records/selftest-phase-b.txt` in this folder (MOB-18).

| # | Question | Result | Receipt |
| --- | --- | --- | --- |
| Q3 | `jira:issueContext` shows a lozenge from `dynamicProperties` while collapsed | **Handler proved; display not seen by me** | `panelStatus` answered `{"status":{"type":"lozenge","value":{"label":"On the registry","type":"success"}}}`. I did not open Jira in a browser (no window on his display), so the collapsed panel itself is not seen |
| Q4 | A read only `jira:customField` of type string is set by the app and found by search | **Passed** | `PUT /rest/api/3/app/field/customfield_10841/value` answered 204. `"Upstream fix" = "On the registry"` and `cf[10841] = "On the registry"` both found MOB-18. Trap: `cf[10841] ~ "registry"` found nothing (this field type matches whole values only), and a plain `GET issue` hides the value until an admin puts the field on a screen |
| Q5 | The app comments, removes the flag, and moves a status as itself | **Comment and flag passed; move not run live** | `comments: 1`, `flaggedBefore: true`, `flaggedAfter: null`. A move needs an admin setting; its rule (never move a done work item) is tested with fakes |
| Q6 | A scheduled trigger fans out through a queue to consumers (proved on 8 Dec 2026, on the build before rule 93, when the trigger ran every five minutes; it runs every hour since 10 Dec 2026) | **Passed** | `queued: true`; the consumer logged `check github:pydantic/pydantic#13993: read false, 0 work items` four times (the self check had already taken its tracker away, so 0 is right) |
| Q7 | A `graph:connector` takes tracked items into Rovo search | **Not tried** | Optional. The brief enters Teamwork Graph only if proved live; not built in Phase B |

Also proved live in the same run:
- Rule 14 on real Jira text: `linksFound: 1` from "Blocked by" in the description.
- Rule 12: a second check of the same upstream item gave `woke: 0`, and the work item still had 1 comment.
- The wake comment mentions the assignee first (MOB's default assignee is a bot, so it starts `@config-fy26-bot`).
- `app.rovo` metadata: `forge lint` warns it is "now required when using rovo:skill or rovo:mcp modules ... before 5 Jan
  2027", yet the same lint refuses it: "app should NOT have additional property 'rovo'". So the manifest leaves it
  out for now. Add it when the CLI's schema takes it.

## Phase C live checks (8 Dec 2026, about 4:50 PM Jamaica time, development)

| Check | Result | Receipt |
| --- | --- | --- |
| The starter project on a site that already has projects | **Passed** | `?what=starter`: "Created OFDS with 3 work items. Each one tracks a live example. OFDS-1 was woken now: that fix has arrived." Then OFDS-1 On the registry woken, OFDS-2 Fixed, OFDS-3 Reported. Then Remove: "Removed 3 work items, 1 project. Nothing else was touched." Run twice, before and after the last deploy |
| The Phase B self check again, on the final build | **Passed** | `records/selftest-phase-c.txt` (MOB-19): link found, 1 comment, flag off, a second check woke 0, the field found by all three searches, queued |

## Unattended runs on development (8 Dec 2026, evening Jamaica time)

| Check | Result | Receipt |
| --- | --- | --- |
| The five minute sweep runs by itself (the build of 8 Dec 2026, before rule 93; since 10 Dec 2026 the sweep runs every hour, proved in the rows below) | **Passed** | Forge logs: `2026-12-08T22:53:28.681Z sweep: 0 due of 3` and `2026-12-08T22:58:27.844Z sweep: 0 due of 3`, five minutes apart, with the starter project's 3 trackers kept on the site. Nothing was due: each was read minutes before |
| The sweep sends a due check through the queue by itself (the build of 8 Dec 2026, before rule 93) | **Passed** | Forge logs: `2026-12-08T23:53:27.991Z sweep: 1 due of 3`, then `2026-12-08T23:53:32.323Z check github:rails/rails#58875: read true, 1 work items, woke 0, stop Fixed`. The Rails fix was due 60 minutes after its last read; the queue job read it 4.3 s after the sweep and woke nothing, since no release holds it |
| The hourly sweep runs by itself (the build of 10 Dec 2026, rule 93) | **Passed** | Forge logs: `2026-12-10T01:33:52.616Z sweep: 0 due, 2 soon, of 18`, 3 minutes after the development deploy at 1:30:50 AM UTC, with 18 trackers on the site. Nothing was due that minute; 2 reads were due within 15 minutes |
| The hourly sweep queues a read due soon with its delay, and the queue runs it on time (the build of 10 Dec 2026, rule 93) | **Passed** | Forge logs: `2026-12-10T01:40:28.609Z check gitlab:ase/ase!4378: read true, 1 work items, woke 0, stop Fixed` and `2026-12-10T01:45:31.878Z check github:pnpm/pnpm#18816: read true, 1 work items, woke 1, stop On the registry`, both 60 minutes after their last reads (12:40 and 12:45 AM UTC). The second found pnpm 12.29.0 on npm and woke MP-11: `records/live-wake-mp-11.txt` |
| The meter counts the checks set aside and every charge on Forge storage (the build of 10 Dec 2026, rule 94) | **Passed** | After the development deploy at 2:10:20 AM UTC the page said `"fairUse": {"ok": true, "used": 194.2, "cap": 500}`; one sweep logged `2026-12-10T02:10:34.809Z sweep: 0 due, 2 soon, of 18`; the page then said `"used": 210.5`: 15 set aside for the 2 checks, plus the sweep run and two page reads. The meter writes with the set that returns the old value. The 2 checks then ran in 4.0 s and 13.2 s (`2026-12-10T02:15:28.707Z check github:rails/rails#58875: ... 4.0 s`, `2026-12-10T02:15:38.847Z check github:astral-sh/uv#23576: ... 13.2 s`), inside the 30 second limit: 13.2 s is 3.3 GB s of the 7.5 set aside |
| Atlassian's filter lets through only work item changes the app can use (the build of 10 Dec 2026, rule 95) | **Passed** | On the development site, as a person through Jira's API, one work item DESIGN-8, about 45 s between steps (UTC). Made at 2:52:16: `02:52:17.067Z event created:issue DESIGN-8`. Description given a link at 2:53:02: `02:53:03.377Z event updated:issue DESIGN-8`, `02:53:07.091Z links DESIGN-8: 1 new`. Priority at 2:53:49 and labels at 2:54:36: no line, the app did not run. Summary at 2:55:23: `02:55:23.604Z event updated:issue DESIGN-8`. Comment at 2:58:37: `02:58:37.849Z event commented:issue DESIGN-8`. Deletes pass too: `02:46:30.656Z event deleted:issue ITS-6343` (another lane's item, same build) |
| A work item made by a person is woken with no click | **Passed** | OFDS-4 made through Jira's API at 6:27:17 PM, assigned, flagged "Impediment", description "Blocked by https://github.com/pydantic/pydantic/issues/13993". The app's event trigger found the link and woke it: field "Upstream fix" set at +5.2 s, the comment mentioning the assignee at +6.0 s, the flag taken off at +6.6 s (Jira's own change history). Raw answer, account ids removed: `docs/submission/out-for-delivery/wake-on-ofds-4.txt` |

## A live wake outside the starter project, and the gadget with a real arrival (9 Dec 2026, development)

Run at about 4:59 AM Jamaica time (9:59 AM UTC) through the development only self check trigger, route
`?what=livewake`, on MOB ("Mobile Application"), an ordinary project on the development site that the starter project
did not make. The route makes one work item as the app, assigns it, writes "Blocked by" and a link in its description,
flags it as a person would, then runs the same link finder the work item event runs, and reads the work item back with
Jira's change history. It keeps the work item, so it can be seen and pictured; `?what=delete-livewake` removes only work
items with its own label.

| Work item | Waits on | What the app did | Receipt |
| --- | --- | --- | --- |
| MOB-22 | yt-dlp pull request 17840, "[utils] `LenientJSONDecoder`: Fix error reporting" (merged 1 Dec 2026, in release 2026.12.06 of 6 Dec, on PyPI the same day) | Field "Upstream fix" set to On the registry at +3.8 s, the comment mentioning the assignee with `pip install yt-dlp==2026.12.06` at +4.3 s, the flag taken off at +4.9 s | `records/live-wake-mob-22.txt` (Jira's own answer, account ids removed); gallery 05. The run put the flag on before the wake, so there was one to take off |
| MOB-23 | pydantic issue 13993 (on PyPI since 29 Oct 2026) | Woken the same way: 1 comment | the gadget answer below |
| MOB-24 | rails/rails pull request 58875 (merged 25 Sep 2026, in no release yet) | No comment, field Fixed, verdict "Not sure" from the project's release rhythm (rule 30: Rails releases about every 33 days) | the gadget answer below |

Then `?what=gadget` returned the dashboard gadget's answer for the site: "1 fix arrived this week. 1 is waiting for a
release. 1 arrived before." with MOB-22 under "Arrived this week", MOB-23 under "Arrived earlier" and MOB-24 under
"Still waiting". Saved as given in `records/gadget-live.txt`; still 07
is the app's own gadget screen drawing that answer. Read again at 2:21 PM UTC after rules 30 and 31, so MOB-24 now says "Not sure": "It releases only about every 33 days, too seldom to count on", and ends with "In past cases like this, 3 to 5 in 10 fixes shipped within 30 days."

The first time (MOB-21), the comment mentioned MOB's default assignee, a bot account. MOB-21 was removed with
`?what=delete-livewake` and the three above were made with a person assigned, as a team would.

## The "Upstream fix" field on any project, from Settings (9 Dec 2026, development)

The dev only trigger `?what=fieldadd&key=MOBL` makes the same two calls Settings makes, `fieldScreens` and then
`addFieldToScreens`, and checks again. Raw answer: `records/field-on-screens-mobl.txt`, read at 11:12 AM UTC.

| Step | What the app said |
| --- | --- |
| Check | "MOBL uses 2 screens. "Upstream fix" is missing from 2." (MOBL: Scrum Default Issue Screen, MOBL: Scrum Bug Screen; 0 other projects share them) |
| Add | "Added "Upstream fix" to 2 screens of MOBL. Its work items show the field now." |
| Check again | ""Upstream fix" is already on every screen of MOBL." |

The same check on three team-managed projects (MOB, MPLAT, CX) answered that they keep their own fields and changed
nothing. Still 08 is the Settings screen drawing the check answer.

## The panel tells an admin when "Upstream fix" is missing (9 Dec 2026, development)

Rule 33. MP is a company-managed project on the development site; its 2 screens did not show "Upstream fix". A test
work item MP-5 was made there with a Rails link (self check `what=livewake`, no assignee), and the panel's own handler
was called for it (`what=panel&key=MP-5`, as the app, which counts as an admin). Its answer held
`"field": {"projectKey": "MP", "missing": 2, "screens": 2}`, which the panel shows as "Upstream fix is missing from 2
of 2 screens of MP" with the "Check its screens" button. MP-5 was deleted right after (`what=delete-livewake`).
Saved in `records/field-hint-mp.txt`.

## The wake comment with its dates as a list (9 Dec 2026, development)

Rule 34. A test work item MP-7 was made in the ordinary project MP with the pydantic link (`what=livewake`, no
assignee). The fix was already on PyPI, so the app woke it at once. Jira rendered the comment as a paragraph, a list of
4 stops with their dates, then "Install:" with `pip install pydantic==2.14.2` as code, the link and the read date.
Saved in `records/wake-comment-list-mp-7.txt`. MP-7 was
captured live in Jira and then deleted (`what=delete-livewake`), 9 Dec 2026. Stills 00, 13 and 15 were later retaken on the production install, on OFDS-1 in the starter project.

## A wake from a GitLab link (9 Dec 2026, development)

Rule 36. A test work item MP-8 was made in the ordinary project MP with "blocked by" a gitlab.com link, ASE issue 2056
(`what=livewake`, no assignee). The app read gitlab.com through Forge, followed the fix to merge request 4325 (merged
11 Nov 2026), tag 3.30.0 (27 Nov) and ase 3.30.0 on PyPI (27 Nov), and woke the work item 8.6 seconds after it was made:
the field "Upstream fix" says "On the registry", the flag is off, and the comment lists the four stops with
`pip install ase==3.30.0`. Saved in `records/gitlab-wake-mp-8.txt`. Adding gitlab.com as an outside address made this a major version: the development install
was upgraded with `forge install --upgrade`.

## The live examples after round 22 (9 Dec 2026, development)

After the deploy, the self check read the app page and the gadget on the development site. The three live examples:
pydantic 13993 "On the registry", "No need to wait"; Vite pull request 24322 "Fixed", "Wait"; TypeScript 63769
"Reported", "Work around". The site tracks 4 work items, so the gadget shows them and no examples; the examples show
only on a site that tracks nothing (`apps/out-for-delivery/test/home.test.tsx`). Saved in
`records/first-screen-live.txt`.

## The wake lists the workaround noted on the work item (9 Dec 2026, development)

MP-9 was made in an ordinary project with the line "Workaround: we pass mode="serialization" in export/schema.py until
the fix ships (our pull request 41)." and "Blocked by" pydantic issue 13993. The app found the link and woke it, 8.1
seconds from the request to the read back. Its comment lists the stops, the install line, and under "Now you can undo
the workaround noted on this work item:" that line (rule 43). No person is assigned. Saved in
`records/workaround-wake-mp-9.txt`.
