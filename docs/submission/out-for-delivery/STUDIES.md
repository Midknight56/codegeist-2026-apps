<!-- Copy of docs/reports/out-for-delivery/studies/README.md (made by apps/out-for-delivery/scripts/judge-files.mjs). -->
# Out for Delivery: the studies

Names used here: MOB, MOBL and MP are ordinary test projects on the app's development site (a key such as MP-10 is one work item there), and OFDS is the starter project the app makes; S1 to S8 are the studies in `STUDIES.md`; "rule N" is a rule of the app in `RULES-OFF.md`, each with a test that fails when the rule is switched off.

Read on 8 and 9 Dec 2026 from public GitHub and the registries, through the signed in GitHub command line tool, and (S4) from 17 public Jira sites with no account. Read only: no
comment, no reaction, no write anywhere. Every route in both studies was found by the app's own engine
(`packages/engines/out-for-delivery/src`), the same code that runs in Jira, so the studies also run the engine on
2,617 real upstream items (1,148 in S1, 280 in S2, 674 in S3, 515 in S4). S5 runs the app's "wait or work around" advice
back in time on the waits of S1 and S3 and checks it against what happened.

## Headline numbers

Worked out from the rows of S4 and S7 by `apps/out-for-delivery/scripts/headline.mjs`; a test (rule 49) fails if a
judge file gives other numbers.

1. On 17 public Jira sites, 1,911 work items made since 1 Dec 2023 name a GitHub fix outside the site and say they
   wait on it. S4 read 370 of them (at most 3 per project); in 21 the fix became installable while they were open.
2. S7 read a random 300 of the 1,541 the cap left out; in 10 the fix arrived while open. So 21 + 10 = 31 of the 670 read.
3. Scaled to all 1,911: 21 + 10 x 1,541 / 300 = about 72. 11 of the 31 still have no comment, median 32.4 days
   (8 in S4, median 39.7; 3 in S7, median 9.2). Over 1,200 days of silence in all.
4. The search needs the word "upstream", so about 72 is a floor. The audience: about 89,400 work items still open on
   those 17 sites link to GitHub (S6).
5. For one team it is rare: 24 of the 170 projects read had such a wait in the 3 years the search covers.

## Index

Every raw file named here is in the `studies/` folder next to this file.

| Study | Question | Main result | Files |
| --- | --- | --- | --- |
| S1 | Open GitHub issues that wait upstream: is the fix already out? | 156 of 836 wait on a fix already in a release; median 39 days with no comment since | `studies/S1-summary.txt`, `studies/S1-cases.txt` |
| S2 | After a merge, how long until a release and the registry? | 231 of 280 in a full release, median 11.3 days; 10 found only through the release notes (a copy on a release branch) | `studies/S2-summary.txt`, `studies/S2-cases.txt` |
| S3 | Closed waiting issues: how long after the fix arrived did the team act? | 77 of 486 saw the fix arrive while open; 21 waited over 30 days | `studies/S3-summary.txt`, `studies/S3-cases.txt` |
| S4 | The same on 17 public Jira sites | 21 of 370 saw the fix arrive while open; 8 silent, median 39.7 days | `studies/S4-summary.txt`, `studies/S4-cases.txt` |
| S5 | Was "wait or work around" right? Backtest and held-out test | See the S5 section | `studies/S5-summary.txt`, `studies/S5-cases.txt`, `studies/S5-heldout-summary.txt`, `studies/S5-heldout-cases.txt`, `studies/S5-S4-heldout-summary.txt`, `studies/S5-S4-heldout-cases.txt`; earlier rules: the five `studies/S5-*-rule-*.txt` files |
| S6 | How many public Jira work items link to GitHub? | About 89,400 still open on the 17 sites | `studies/S6-summary.txt` |
| S7 | How many did S4 leave out? | 10 of a random 300 of the 1,541 left out | `studies/S7-leftout-summary.txt`, `studies/S7-leftout-cases.txt` |
| S8 | Does "wait or work around" beat a plain rule? | "Wait" right 80 in 100 against 62; "Work around" no better than a plain rule | `studies/S8-baseline-summary.txt` |

How to run them again (the cache folder makes a stopped run resume):

```bash
npx esbuild packages/engines/out-for-delivery/study/s1.ts --bundle --platform=node --format=esm --outfile=<scratch>/s1.mjs
node <scratch>/s1.mjs <cache folder> docs/reports/out-for-delivery/studies
npx esbuild packages/engines/out-for-delivery/study/s2.ts --bundle --platform=node --format=esm --outfile=<scratch>/s2.mjs
node <scratch>/s2.mjs <cache folder> docs/reports/out-for-delivery/studies
npx esbuild packages/engines/out-for-delivery/study/s3.ts --bundle --platform=node --format=esm --outfile=<scratch>/s3.mjs
node <scratch>/s3.mjs <cache folder> docs/reports/out-for-delivery/studies 600
npx esbuild packages/engines/out-for-delivery/study/s4.ts --bundle --platform=node --format=esm --outfile=<scratch>/s4.mjs
node <scratch>/s4.mjs <cache folder> docs/reports/out-for-delivery/studies 20
npx esbuild packages/engines/out-for-delivery/study/s5.ts --bundle --platform=node --format=esm --outfile=<scratch>/s5.mjs
node <scratch>/s5.mjs <cache folder> docs/reports/out-for-delivery/studies
npx esbuild packages/engines/out-for-delivery/study/s5-heldout.ts --bundle --platform=node --format=esm --outfile=<scratch>/s5h.mjs
node <scratch>/s5h.mjs <cache folder> docs/reports/out-for-delivery/studies
node <scratch>/s5.mjs <cache folder> docs/reports/out-for-delivery/studies S4
npx esbuild packages/engines/out-for-delivery/study/s6.ts --bundle --platform=node --format=esm --outfile=<scratch>/s6.mjs
node <scratch>/s6.mjs docs/reports/out-for-delivery/studies
S4_MODE=leftout S4_SAMPLE=300 node <scratch>/s4.mjs <cache folder> docs/reports/out-for-delivery/studies 20
node packages/engines/out-for-delivery/study/s8-baseline.mjs docs/reports/out-for-delivery/studies
```

| File | What it holds |
| --- | --- |
| `S1-sample.json` | The 851 waiting issues kept, and the upstream links of each |
| `studies/S1-cases.txt` | One row per waiting issue: its upstream items, each stop, the first fix, the release, the last comment from a person, the dead wait |
| `studies/S1-summary.txt` | The counts below |
| `studies/S2-cases.txt` | One row per merged fix: merge time, first full release that holds it and how it was found, registry version and time, the branch it was merged into |
| `studies/S2-summary.txt` | The counts below |
| `S3-sample.json` | The 490 closed waiting issues kept, in the seeded order, and the upstream links of each |
| `studies/S3-cases.txt` | One row per closed waiting issue: its upstream items and stops, when the fix could be installed, the first action by a person after that, the close |
| `studies/S3-summary.txt` | The counts in S3 below |
| `S4-sample.json` | The 253 Jira work items kept and the GitHub links of each |
| `studies/S4-cases.txt` | One row per Jira work item: its GitHub items and stops, when the fix could be installed, the first action by a person after that |
| `studies/S4-summary.txt` | The counts in S4 below |
| `s1-run.log`, `s2-run.log`, `s3-run.log`, `s4-run.log` | What each run did, with its read counts |

## S1: waiting on something that already happened

**Question.** Of open issues that say they wait on another project, how many wait on a fix that is already out, and for how long has nobody said so?

**Method.**
1. Search open issues with any of 14 waiting labels: `upstream`, `upstream issue`, `upstream bug`, `upstream-bug`, `upstream-issue`, `blocked-upstream`, `blocked upstream`, `blocked: upstream`, `blocked-by-upstream`, `status: upstream`, `status: blocked upstream`, `waiting for upstream`, `waiting-for-upstream`, `needs upstream fix`. GitHub's search returns at most 1,000 per query, so the large `upstream` label was read in three orders (best match, newest, recently updated). 5,143 issues after removing repeats.
2. Keep those that name an issue or pull request in another repository, in the first post or, if none, in the comments: 2,237.
3. Keep active projects (not archived, a push in the last 12 months), at most 3 issues per project: **851 waiting issues in 503 projects**. Up to 3 upstream items per issue: 1,148 upstream items, 22 of them not readable (private or gone).
4. The engine reads each upstream item's route. "Fixed" needs a merged pull request or a closing commit. An issue closed as done with no change found is "Change not traced", not fixed.
5. "Arrived" is the time the fix reached the registry, or its release when the registry was not checked.
6. Dead wait: calendar days from the arrival to the next comment from a person on the waiting issue (bots left out), or to today if there is none.

**Results.**

| Count | Value |
| --- | --- |
| Waiting issues with at least one readable upstream item | 836 |
| At least one named upstream item is fixed | 264 (32%) |
| Every named upstream item is fixed | 179 |
| That fix is in a release (at least one named item) | 156 (19%) |
| Every named upstream item is in a release | 91 |
| Of those 91, the upstream belongs to another owner | 70 |
| Of those 91, no comment from a person since the first fix | 36 |
| Dead wait, all 156 | median 39 days; a quarter over 202 days; 48,394 days in all |
| Dead wait, the 91 where everything named is released | median 32 days; a quarter over 204 days |
| Days since the first fix, the 264 | median 90; a quarter under 26; a quarter over 616 |
| An upstream item was closed as not planned or duplicate | 92 |
| An upstream item was closed as done with no change found | 195 (163 with no traced fix at all) |
| Everything named is still open | 346 (41%) |

Two of the 36, checked again by hand the same day:

| Waiting issue | Upstream fix | What happened |
| --- | --- | --- |
| `DKISTDC/dkist#269`, open, label "Upstream Issue" | `astropy/astropy#18311`, merged 1 Oct 2025 | astropy 7.2.0 holds it (compare status `behind`); on PyPI since 25 Nov 2025. Last comment on the waiting issue: 7 Jul 2025 |
| `salesforce-misc/trellis#2143`, open, label "Upstream Bug" | `rails/rails#58875`, merged 25 Sep 2026 | Its first post says "Close it once a released Rails 8.1.x carries the fix." No release holds the fix yet. This is the case the app watches for: it wakes the work item on the day a release does |

**Limits.** GitHub's search order is not a random draw. Labels are set by people and mean slightly different things.
Three items per issue at most. An issue that waits on one of several named items counts as arrived when any one
arrives; the "every named item" rows are the strict count. Arrival is not proof that the waiting project can take the
fix (a major version, a platform). Comments are the only touch counted: a label change or a linked commit is not.

## S2: closed is not shipped

**Question.** After a fix is merged, how long until a full release holds it and the registry serves it?

**Method.** 62 well known projects (38 on npm, 24 on PyPI). For each, up to 5 merged pull requests with "fix" in the
title, merged from 1 May to 30 Sep 2026, in GitHub's default search order. The engine finds the first full release (not
a draft, not a prerelease) whose tag holds the merge commit, or whose notes name the pull request when a project copies
fixes to a release branch. Then the version on npm or PyPI and its publish time. At most 15 release checks and 10 pages
of releases per fix.

**Results.**

| Count | Value |
| --- | --- |
| Merged fixes read | 280, in 59 projects (3 had none in the window) |
| In a full release | 231 (83%) |
| Found through the release notes (copied to a release branch) | 10 |
| Days from merge to that release | median 11.3; a quarter under 3.4; a quarter over 30.6; one in ten over 61.7; longest 147.8 |
| Over 7 days, over 30 days | 147, 59 |
| On the registry | 208; median 11.7 days from merge |
| Registry publish within a day of the release | 204 of 208 |
| No full release holds it yet | 47 |
| The check stopped at its limit of 15 releases | 2 (not counted as "not released") |

The 47 by where the fix was merged:

| Where | Count | Checked |
| --- | --- | --- |
| The default branch, project publishes releases | 23 | By hand, all 23: none of the project's newest 3 tags hold the merge commit. Some are only in test versions, such as fastify `v6.0.0-alpha.6` and material-ui `v10.0.0-alpha.0` |
| The default branch, project publishes tags but no GitHub releases (pip, mypy, django) | 12 | The engine says "This project publishes no releases here, so no release can be named." Not counted as a delay |
| The next major line (vue `minor`, msw `feat/3.0`) | 7 | Only prereleases can hold them yet |
| A bot's update branch (streamlit) | 5 | Not a fix on a release line |

Median days to release by project, a few: msw 0, zod 0.1, fastapi 0.4, uv 0.6, vite 3.3, ruff 6.4, eslint 9.1, next.js 12.3,
TypeScript 15.1, pydantic 24.3, axios 28.8, pytest 41.7, express 47.7, prettier 60.4, storybook 69.2, numpy 77.9,
tailwindcss 81.5. All 59 are in `S2-cases.csv`.

**Limits.** Five pull requests per project is a small number, and "fix" in the title is a rough filter. A fix merged
near 30 Sep had less time to reach a release than one merged in May. A project that ships from a release branch and
does not name the pull request in its notes cannot be traced this way; the engine then says so and does not guess.

## S3: how long after the fix arrived did the waiting team act

Read on 9 Dec 2026 (2:54 AM to 3:23 AM UTC), with the Go, crates.io and Maven Central stops of the engine in place.

**Question.** S1 counts open issues. S3 asks the closed ones: when the fix a team waited for could be installed, how
long until a person on the waiting issue did something (a comment or the close)? That gap is the time a wake could save.

**Method.**
1. Search closed issues, closed as done in the 12 months to 9 Dec 2026, with the same 14 waiting labels as S1. Closed
   as not planned or as a duplicate is left out: nothing was waited out there. 3,033 issues after removing repeats.
2. Shuffle them with a fixed seed (20261209, in `study/s3.ts`), so the pick is not GitHub's search order and the run
   gives the same issues again. Go down the shuffled list and keep an issue when it names an issue or pull request in
   another repository and its project is active, at most 3 per project, until 490 are kept (1,693 looked at).
   **490 closed waiting issues in 285 projects**; 674 upstream items, 7 not readable.
3. The engine reads each upstream item's route. "Installable" is the time the fix reached the registry (npm, PyPI, the
   Go module index, crates.io, Maven Central), or its release when no registry stop applies. With several named items,
   the first one installable counts.
4. The first action is the first comment by a person (bots left out) after that time, or the close if it came first.

**Results.**

| Count | Value |
| --- | --- |
| Closed waiting issues with at least one readable upstream item | 486 |
| No named item ever became installable (not fixed, not released, or closed with no change found) | 318 |
| The fix was out before the issue was opened | 31 |
| The fix became installable only after the issue was closed (the team worked around it or closed it first) | 60 |
| **The fix became installable while the issue was still open** | **77 (16%), in 60 projects** |
| Of the 77: days to the first action by a person | median 2.8; a quarter under 0.5; a quarter over 40.3 |
| Of the 77: no action for over 1 day, over 7 days, over 30 days | 46, 31, 21 |
| Of the 77: days in all between arrival and the first action | 7,142 |
| Of the 77: days from arrival to the close | median 10.9; a quarter over 140; 28 over 30 days |
| The first action was a comment, the close | 52, 25 |
| Arrival found on a registry, at a release | 18, 59 |

Three of the 77, checked again by hand on GitHub the same day:

| Waiting issue | Upstream fix | What happened |
| --- | --- | --- |
| `shikijs/shiki#682`, opened 20 May 2024 | `vuejs/vitepress#4100` | The fix was on npm from 7 Oct 2024. The issue was closed on 7 Dec 2026 with "VitePress added meta forwarding for imported code snippets in https://github.com/vuejs/vitepress/pull/4100": 791 days later. Two more shiki issues (#662, #672) waited on the same fix and closed the same day |
| `microsoft/vscode#85798`, opened 29 Nov 2019 | `electron/electron#44341`, closed 21 Oct 2024 | The engine found the fix on npm from 26 Mar 2025. The issue was verified and closed on 1 Dec 2026: 616 days later |
| `withstudiocms/studiocms#1409`, opened 2 Mar 2026 | `kysely-org/kysely#1722` | On npm from 13 Mar 2026. First action 17 Mar 2026 ("Once ... pull/1504 merges, this should be resolved"): 3.2 days. A quick case |

**Limits.** The labels are still a filter set by people; the shuffle removes GitHub's order, not the label bias. Only
16% of closed waiting issues had the fix arrive while they were open, so the 77 is a small number and the long tail
(21 over 30 days) carries the total. A comment after arrival is not proof that the person knew of the fix, and a
close may be a cleanup. Labels, linked commits and work outside GitHub are not counted. A person's first action is
counted even when it says the fix does not work for them.

## S4: the Jira side, on 17 public Jira sites

Read on 9 Dec 2026 (9:54 AM to 10:04 AM UTC) from every public Jira site we found that answers a search with no
account: Apache (issues.apache.org/jira), Red Hat (redhat.atlassian.net), MongoDB (jira.mongodb.org), MariaDB
(jira.mariadb.org), Atlassian's own (jira.atlassian.com), XWiki, Whamcloud, Qt, Moodle, Liferay, SonarSource, OpenMRS,
Percona, Rubin Observatory, Hibernate, ONAP and Sakai. The first run, earlier the same morning, read only Apache and Red
Hat and found 11; this run read 15 more sites.

**Question.** S1 and S3 are GitHub issues. S4 asks the same of Jira work items: when the fix a work item waits for in
a GitHub project can be installed, how long until a person on the work item does something?

**Method.**
1. Search each site with `text ~ "github.com" AND text ~ "upstream" AND created >= "2023-12-01"`, newest first, up to
   2,000 work items a site: 5,259 in all (Red Hat stopped at the 2,000 cap; every other site was read to its end).
2. Keep a work item when its description or comments name an issue or pull request on GitHub outside the site's own
   organisation and use words that say it waits ("upstream", "blocked by", "waiting for", "depends on", "once ...
   released" and the like): 1,911. At most 3 per Jira project: **370 work items in 170 projects**;
   515 GitHub items, 17 not readable.
3. The engine reads each GitHub item's route. A work item's fix is installable only when every named item it reads is
   released or on the registry; the day is the last of them.
4. The first action is the first comment by a person (app and bot accounts left out) after that day, or the
   resolution if it came first.

**Results.**

| Count | Value |
| --- | --- |
| Work items with at least one readable GitHub item | 359 |
| **The fix became installable while the work item was open** | **21 (6%)**, on 8 of the 17 sites |
| Of the 21: a person acted after it | 13, median 6.7 days; 6 over 7 days, 1 over 30 days |
| Of the 21: no comment and not resolved since | 8, median 39.7 days so far; 5 over 30 days |
| Of the 21: days in all between arrival and the first action, or 9 Dec 2026 | 1,149 |

Work items kept per site: Apache 67, Red Hat 186, MongoDB 33, MariaDB 10, Atlassian 2, XWiki 5, Whamcloud 0, Qt 14, Moodle 6, Liferay 9, SonarSource 4, OpenMRS 2, Percona 20, Rubin Observatory 7, Hibernate 3, ONAP 2, Sakai 0.

The 21 work items (status is Jira's own status group; names come in the site's default language for a reader
with no account, so `studies/S4-cases.txt` shows some in Chinese):

| Work item | Site | Waits on | Installable | Then | Status now |
| --- | --- | --- | --- | --- | --- |
| RHCLOUD-53997 | Red Hat | RedHatInsights/insights-schemas-java #249 | 4 Dec 2026, release | nothing for 5.1 days | in progress |
| QTBUG-152258 | Qt | spdx/ntia-conformance-checker #481, spdx/ntia-conformance-checker #482 | 27 Nov 2026, registry | nothing for 12.2 days | open, not started |
| ENTMQSTPR-196 | Red Hat | kroxylicious/kroxylicious #5289 | 19 Nov 2026, release | nothing for 19.8 days | open, not started |
| ENTMQSTPR-193 | Red Hat | kroxylicious/kroxylicious #4959 | 19 Nov 2026, release | a comment 3.8 days later | done |
| RHDHPLAN-1972 | Red Hat | backstage/backstage #36512 | 17 Nov 2026, release | a comment 6.7 days later | open, not started |
| MON-4725 | Red Hat | open-telemetry/opentelemetry-collector-contrib #52252, open-telemetry/opentelemetry-collector-contrib #52224 | 7 Nov 2026, registry | nothing for 32.4 days | open, not started |
| PHPLARA-311 | MongoDB | laravel/framework #62208 | 27 Oct 2026, release | a comment the same day | done |
| HMS-11480 | Red Hat | osbuild/image-builder #2765 | 27 Oct 2026, release | resolved 34 days later | done |
| MDEV-41376 | MariaDB | mroonga/mroonga #1262 | 23 Oct 2026, release | nothing for 46.9 days | in progress |
| MDEV-41287 | MariaDB | mroonga/mroonga #1159 | 2 Oct 2026, release | a comment 21.3 days later | done |
| TIKA-4776 | Apache | drewnoakes/metadata-extractor #738, drewnoakes/metadata-extractor #739 | 22 Jul 2026, registry | a comment 0.2 days later | done |
| MONGOSH-3480 | MongoDB | nodejs/node #64222 | 8 Jul 2026, release | resolved 7.3 days later | done |
| QTQAINFRA-7902 | Qt | microsoft/vcpkg-tool #2004 | 27 May 2026, release | a comment 0.5 days later | done |
| JAMES-3979 | Apache | linagora/tmail-backend #1438 | 25 Feb 2026, release | nothing for 286.8 days | open, not started |
| OOM-3360 | ONAP | chartmuseum/helm-push #225 | 9 Feb 2026, registry | nothing for 303.4 days | open, not started |
| MNG-8632 | Apache | eclipse-sisu/sisu-project #174 | 7 Feb 2026, release | nothing for 304.6 days | open, not started |
| EF-256 | MongoDB | microsoft/semantic-kernel #12860 | 8 Aug 2025, release | resolved 10.3 days later | done |
| MNG-8170 | Apache | jline/jline3 #1031, fusesource/jansi #292 | 29 Apr 2025, release | resolved 1.6 days later | done |
| PKG-195 | Percona | timescale/timescaledb #6949 | 8 Oct 2024, release | a comment 21.3 days later | done |
| SONAR-22588 | SonarSource | redhat-certification/chart-verifier #465 | 14 Aug 2024, release | a comment 29.9 days later | done |
| MINVOKER-351 | Apache | codehaus-plexus/plexus-xml #28 | 21 May 2024, registry | resolved 1 days later | done |

Checked again by hand on 9 Dec 2026: MON-4725 is "To Do" with 0 comments; ENTMQSTPR-196 is "New" with 0 comments;
MNG-8632 is open, its last comment is of 7 Jul 2025, and sisu-project #174 was closed on 4 Apr 2025. MDEV-41376's last
comment is of 5 Oct 2026, before its mroonga fix shipped on 23 Oct. QTBUG-152258's last comment is of 12 Nov 2026,
before its fix reached the registry on 27 Nov.

**What the delay costs.** S4 does not measure money. It measures time: in these 21 work items, 1,149 days passed in
all between the fix being installable and a person acting on the work item, or until 9 Dec 2026 for the 8 that have
no action yet. Each of those days is a day the work item stayed blocked, or a workaround stayed in place, after it did
not need to.

**Limits.** 21 is still a small number: most work items that name a GitHub fix are still waiting for it, or were
closed before it shipped. The text search of Jira is loose, and a word like "upstream" does not prove the work item
waited on that item. Some Red Hat work items track their own team's upstream project, not someone else's. A comment
after arrival is not proof that the person knew of the fix. Jira's own links and remote links were not read; only the
text. Only public Jira sites can be read, and public sites are mostly open source projects, not company teams.

## S5: was "wait or work around" right? A backtest, then a held-out test

Run on 9 Dec 2026 with the app's own `adviceOf()`. The backtest uses the waits of S3 (closed) and S1 (open). The
held-out test uses the 280 merged fixes of S2, which played no part in setting any rule. Files: `studies/S5-summary.txt` and
`studies/S5-cases.txt` (backtest); `studies/S5-heldout-summary.txt` and `studies/S5-heldout-cases.txt` (held out);
`studies/S5-summary-before-rule-26.txt`, `studies/S5-summary-tuned-rule-26.txt`, `studies/S5-heldout-summary-tuned-rule-26.txt`,
`studies/S5-summary-before-rule-30.txt` and `studies/S5-heldout-summary-before-rule-30.txt` (the earlier rules, kept for the record).

**Question.** On the day a team started to wait, what would the app have said, and was it right?

**Method (backtest).**
1. Every pair of a waiting issue and an upstream item it names (up to 3 per issue): 1,894 pairs.
2. Go back to the day the waiting issue was opened. Put the upstream item back at the stop it had reached that day:
   every later stop is taken away (`routeAsOf()`, rule 25, tested).
3. Read the project's history as it stood that day: its releases published before it (read back far enough to hold 30
   release days), and its issues old enough that their next 30 days had passed by that day.
4. Ask the app's own `adviceOf()` for its verdict. Then look at the 30 days after: "Wait" is right when a release
   holding the fix came; "Work around" is right when no fix came. "Not sure" claims nothing.
5. Left out: 485 pairs whose wait began under 30 days ago (the outcome is not seen yet), 408 whose upstream item was
   reported after the wait began, 55 whose fix was already out that day, 26 reopened items. **920 verdicts were judged.**

**Method (held out).** For each of the 280 merged fixes of S2 (62 projects, merged 1 May to 30 Sep 2026), go back to
the day it was merged, read the project's releases published before that day, and ask `adviceOf()` about a fix that
waits for a release. Right for "Wait" when a release holding the fix came within 30 days (S2 read the release and the
registry for each fix on 8 Dec). Script `study/s5-heldout.ts`. The held-out set is never used to choose a limit.

**How the "Wait" rule was made, step by step.**

| Step | The rule for a merged fix | Backtest (S1 and S3): shipped within 30 days | Held out (S2): shipped within 30 days |
| --- | --- | --- | --- |
| 1. Before the backtest | always "Wait" | 23 of 95 (24%) | 173 of 280 (62%) |
| 2. Rule 26, set on the backtest | "Wait" only with a known rhythm and not more than two usual gaps late | Wait 16 of 32 (50%); Not sure 7 of 63 (11%) | Wait 125 of 190 (66%); Not sure 48 of 90 (53%) |
| 3. Rule 26 after the held-out test | "Wait" only with a known rhythm (at least 4 release days) | Wait 19 of 49 (39%); Not sure 4 of 46 (9%) | Wait 172 of 267 (64%); Not sure 1 of 13 (8%) |
| 4. Rule 30, set on the backtest (the app now) | and only when the project releases about every 10 days or more often | **Wait 9 of 12 (75%); Not sure 14 of 83 (17%)** | **Wait 99 of 124 (80%); Not sure 74 of 156 (47%)** |

Step 2 split the "Not sure" cases in two. Too few releases: 4 of 46 shipped on the backtest and 1 of 13 held out, so
that half held. More than two gaps late: 3 of 17 shipped on the backtest but 47 of 77 held out, near the 62% of all
held-out fixes, so that half did not hold and was taken out (step 3). The card still says how late a release is.

Step 3 left "Wait" right only 19 of 49 times on the backtest, and only a little above saying "Wait" for every fix on
the held-out set (64% against 62%). Step 4 looked for what the right cases had in common. The usual gap between
releases was the clearest sign. Limits from 7 to 45 days were tried on the backtest only:

| Limit on the usual gap | Backtest: every fix with a known rhythm under it | Held out, for reference only |
| --- | --- | --- |
| 7 days | 6 of 9 (67%) | 80 of 98 (82%) |
| **10 days (chosen)** | **9 of 12 (75%)** | **99 of 124 (80%)** |
| 14 days | 11 of 19 (58%) | 123 of 164 (75%) |
| 21 days | 11 of 20 (55%) | 144 of 197 (73%) |
| 30 days | 12 of 31 (39%) | 151 of 214 (71%) |
| 45 days | 18 of 41 (44%) | 166 of 247 (67%) |

10 days had the best share on the backtest, so it was chosen there. Then the held-out run was made once: 99 of 124
"Wait" fixes shipped within 30 days (80%), against 73 of 143 (51%) in slower projects and 1 of 13 (8%) in projects
with too few releases. The limit held on fixes it never saw. Rails releases about every 33 days, so the Rails card,
which said "Wait" before, now says "Not sure".

**Was "Work around" more than the age of the issue?** Old open issues are seldom fixed in any project, so a high share
for "Work around" could come from age alone. Split by age:

| Open issue, on the day the wait began | "Work around": fixed within 30 days | "Not sure", project record known | Every open issue |
| --- | --- | --- | --- |
| Open 30 days or less | **2 of 30 (7%)** | 48 of 170 (28%) | 71 of 326 (22%) |
| Open over 30 days | 4 of 212 (2%) | 3 of 24 (13%) | 13 of 499 (3%) |

For a new issue the project's own record tells something age does not: 7% against 28%. It held in both halves of the
sample (S1: 1 of 13 against 18 of 92; S3: 1 of 17 against 30 of 78). For an issue open over 30 days, age alone tells
nearly as much: 3 in 100 of every such issue were fixed within 30 days. So rule 31 makes the card say that, not that
this project is slow: "Issues open this long are seldom fixed soon in any project: about 3 in 100 within 30 days."

**"Work around" held out, on the Jira work items of S4.** Run on 9 Dec 2026 with the same script and the third
argument `S4` (`node <scratch>/s5.mjs <cache folder> docs/reports/out-for-delivery/studies S4`). The 370 Jira work
items of S4 come from 17 public Jira sites, not from GitHub, and played no part in setting any rule. Each work item's
creation day is the day the wait began. Files: `studies/S5-S4-heldout-summary.txt` and `studies/S5-S4-heldout-cases.txt`. Of 518
pairs, 131 verdicts were judged (240 began under 30 days ago, 118 named an item reported after the wait began, 27
were already out, 2 reopened).

| Verdict on the Jira cases | Count | Fixed (or shipped) within 30 days |
| --- | --- | --- |
| **Work around** | 23 | **1 fixed (4%): 22 of 23 right** |
| of them, issue open 30 days or less | 2 | 0 fixed |
| of them, issue open over 30 days | 21 | 1 fixed (5%) |
| Not sure, on an open issue | 85 | 16 fixed (19%) |
| Every open issue judged | 108 | 17 fixed (16%) |
| Wait | 3 | 3 shipped (too few to count) |

"Work around" held on cases from a different source: 1 in 23 fixed, against 16 in 85 for "Not sure". Most were old
issues, where age alone tells (rule 31). Only 2 were new issues, too few to test the project's own record again. So
rule 35 makes every "Work around" card end with "Not a promise: in past cases like this, over 9 in 10 were not fixed
within 30 days." (236 of 242 on the backtest, 22 of 23 held out).

**Results now.**

| Verdict | Backtest | Held out | Compared with |
| --- | --- | --- | --- |
| **Wait** (merged fix, a release about every 10 days or more often) | 12 cases: **9 shipped (75%)**, due date off by a median 4.8 days | 124 cases: **99 shipped (80%)**, due date off by a median 5.1 days | "Not sure" on a merged fix: 14 of 83 (17%) and 74 of 156 (47%) |
| **Work around**, new issue | 30 cases: **2 fixed (7%)** | Jira (S4): 2 cases, 0 fixed | "Not sure" with a known record: 48 of 170 (28%) |
| **Work around**, issue open over 30 days | 212 cases: 4 fixed (2%) | Jira (S4): 21 cases, 1 fixed (5%) | every open issue that old: 13 of 499 (3%) |

**What the card says because of this.** Rule 29: every "Wait" card ends with "Not a promise: in past cases like this,
about 8 in 10 fixes shipped within 30 days." Rule 30: a slower project gets "Not sure", "It releases only about every
N days, too seldom to count on", and "In past cases like this, 3 to 5 in 10 fixes shipped within 30 days" (17% on the
backtest is lower; 3 to 5 in 10 is what the slower projects did on both sets: 10 of 37 and 73 of 143). Rule 31:
"Work around" on an issue open over 30 days says that age alone tells. Rule 35: every "Work around" card ends with "Not
a promise: in past cases like this, over 9 in 10 were not fixed within 30 days."

**Limits.** Rule 30 was set on only 12 "Wait" cases; the held-out run, with 124, is what makes it stand. The "under 10
in 100" limit of "Work around" was set in round 13, before this backtest, so the backtest is new data for it; the
Jira cases of S4 test it a second time, but hold only 2 new issues. The held-out set was found by a different search (merged fixes in
active projects), and its cases are the day of the merge, not the day a team started to wait. A project's issue list
and releases are read as they are now; issues deleted or moved since cannot be seen. GitHub only.

## S6: how many public Jira work items link to GitHub

Run on 9 Dec 2026 (`study/s6.ts`, file `studies/S6-summary.txt`). One count per site and question on the same 17 public Jira
sites as S4, with no account: Jira Data Center answers its search with an exact total, Jira Cloud with what Atlassian
calls an approximate count. No work item is read, only counted.

| Question (Jira search) | Work items on the 17 sites |
| --- | --- |
| `text ~ "github.com"`: the text links to GitHub | about 1,086,600 |
| and not done | about 89,400 |
| and made in the last 365 days | about 124,400 |

This counts any mention of github.com, not only a fix the work item waits on. S4 checks that one by one: of the work
items its search words found, 370 wait on a GitHub fix. Every site answered. Apache (387,942) and Red Hat (about
282,800) are the largest. The counts give the size of the audience, not a share.

## S7: how many did S4 leave out? 21 is a floor

Run on 9 Dec 2026 (`study/s4.ts` with `S4_MODE=leftout`, files `S7-leftout-*`). S4 found 1,911 work items that name an
outside GitHub item and say they wait, and read at most 3 per Jira project: 370. S7 reads a random 300 (a seeded
shuffle, so it repeats) of the other 1,541, through the same engine and the same rules.

| Count | Value |
| --- | --- |
| Work items read | 300 of 1,541; 276 with at least one readable GitHub item |
| **The fix became installable while the work item was open** | **10** (3.3% of 300) |
| Of the 10: a person acted after it | 7, median 6.1 days |
| Of the 10: no comment and not resolved since | 3, median 9.2 days so far |

**The estimate.** Measured so far: 21 (S4) and 10 (S7) = 31 work items. If the 1,541 left out behave like the 300
read, they hold about 51 such work items (95% interval 28 to 93, Wilson), so about 72 in all among the 1,911 (49 to
114). That is still a floor for these 17 sites: the search needs the word "upstream", Red Hat stopped at its cap of
2,000, and only work items made since 1 Dec 2023 were searched.

The 10: PHPLARA-240 (MongoDB), CNV-101053, ACM-50804, RHEL-316022, OSSM-16442, RHCLOUD-52686, OCPSTRAT-3982 (Red Hat),
MDL-88018, MDL-89129 (Moodle), MDEV-35579 (MariaDB). MDL-88018 has had no comment for 180.9 days after its php-jwt fix
could be installed.

## S8: does "wait or work around" beat a plain rule?

Run on 9 Dec 2026 (`study/s8-baseline.mjs`, file `studies/S8-baseline-summary.txt`). It reads only the held-out cases of S5,
never used to set the app's rules, and scores the app's advice against plain rules a team could write itself.

| Advice | Said | Right | Share right |
| --- | --- | --- | --- |
| **Wait**, merged fixes not yet released (right: installable within 30 days) | | | |
| The app's "Wait" | 124 of 280 | 99 | 80% |
| Plain rule: every merged fix | 280 | 173 | 62% |
| Plain rule: the project releases at least once a month | 214 | 151 | 71% |
| **Work around**, open issues (right: not fixed within 30 days) | | | |
| The app's "Work around" | 23 of 108 | 22 | 96% |
| Plain rule: open over 30 days | 63 | 61 | 97% |
| Plain rule: every open issue | 108 | 91 | 84% |

**What it shows.** "Wait" adds something a plain rule does not: 80 in 100 right against 62 for "always wait" and 71
for "it releases monthly". "Work around" does not: a plain "open over 30 days" rule is as right and says it more
often. So "Work around" is a base rate, and the write-up says so; the card's own words already rest on the age ("Issues
open this long are seldom fixed soon in any project") and say "Not a promise". The app's main job is the follow-through
to the installable version; this advice is a side note on the card.

## What the studies changed in the app

1. The engine said "Not in a release yet" when it had stopped at its limit of release checks. That claim was not
   proved. It now says "It is not in the N releases checked so far", and the next check goes on from there
   (`test/resolve.test.ts`, "no proof, no claim").
2. The S2 hand check first read GitHub's compare answer the wrong way round. The engine reads it the right way
   (`compare/<tag>...<commit>`, `behind` or `identical` means the tag holds the commit); the hand check was redone that way.

## More evidence

The rows moved here from the write-up's Evidence table on 9 Dec 2026, so the write-up keeps its strongest numbers.

| Claim | File |
| --- | --- |
| A wake 4.3 seconds after the work item was made (MOB-22, our development site) | `records/live-wake-mob-22.txt`, `PROOFS.md` |
| A wake from a GitLab link: ASE issue 2056, merge request 4325, tag 3.30.0, ase 3.30.0 on PyPI, woken 8.6 seconds after the work item was made (MP-8, our development site) | `records/gitlab-wake-mp-8.txt`, `PROOFS.md` |
| The field on any project in one click | `records/field-on-screens-mobl.txt`; `stills/08-settings-the-field-on-a-project-in-one-click.png` |
| The panel tells an admin when a project lacks the field (MP, our development site) | `records/field-hint-mp.txt`, `PROOFS.md`; `stills/12-the-panel-asks-an-admin-to-add-the-field.png` |
| The wake comment with the dates as a list and the install line as code (MP-7, our development site) | `records/wake-comment-list-mp-7.txt`, `PROOFS.md`; `stills/00-the-wake-on-a-work-item-in-jira.png`, `stills/13-the-wake-with-its-history-live-capture.png` and `stills/15-the-panel-on-a-woken-work-item-live-capture.png` (OFDS-1, production) |
| The gadget in three parts, and on a fresh install | `records/gadget-live.txt`; `stills/07-gadget-fixes-arrived.png`, `stills/16-the-gadget-on-a-fresh-install.png` |
| Presentation view | `stills/11-presentation-view.png` |
| About 1,086,600 work items link to GitHub on the 17 sites, about 89,400 not done, about 124,400 made in the last year | `studies/S6-summary.txt` (S6 above) |
| 17 Jira sites, 370 work items, 21 arrived while open, 13 acted (median 6.7 days), 8 no comment (median 39.7 days), 1,149 days | `studies/S4-summary.txt`, `studies/S4-cases.txt` |
| A random 300 of the 1,541 waiting work items that the 3 per project limit left out: 10 more; likely about 72 in all (49 to 114) | `studies/S7-leftout-summary.txt`, `studies/S7-leftout-cases.txt` |
| MON-4725 still "To Do" with no comment | `studies/S4-cases.txt`; read again 9 Dec 2026 |
| Cloudflare's vinext issue 3484 waited 59.6 days after its Vite fix reached npm | links in `SOURCES.md` |
| 156 of 851 open waiting GitHub issues name a released fix | `studies/S1-summary.txt` |
| Public Issues Status Checker: a server app, not shown by a Cloud search | its Marketplace page, linked in `SOURCES.md` |
| "Work around" no better than "open over 30 days" | `studies/S8-baseline-summary.txt` |
| The first screen with one box, the advice as one verdict and one reason, a first path for someone who is not an administrator | `home.test.tsx` in `TESTS.md`; `stills/01-first-screen-live-examples.png` |
| A GitHub security advisory page reads as the advisory; filelock GHSA-fmp2-7mgr-gp5h is one of the live examples | `links-tags.test.ts`, `examples-saved.test.ts` in `TESTS.md` |
| No judge file names the owner | `no-owner-name.test.ts`, `OWNER-NAME-CHECK.md` |
| The eight silent work items picture is drawn from the S4 rows by a script | `apps/out-for-delivery/scripts/silent-chart.mjs`, `records/silent-chart-rows.txt` |

