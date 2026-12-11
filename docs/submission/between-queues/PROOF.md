# Between Queues: where each number comes from

Every number in the Devpost text, with its raw file, the script that makes it, and the test that holds it. Raw files are in `raw/` and `records/` beside this file; the judge pack copies both (as `submission/raw/` and `submission/records/`). Every picture is in `stills/`. Dates and copies of each data set are in SOURCES.md.

## The XWiki release (the first screen)

| Number | Raw file | Script | Test |
| --- | --- | --- | --- |
| 90 fixed tickets, 65 counted, 22 developers only, 3 in neither list (XWIKI-22484, XWIKI-22627, XWIKI-22649), as public on 11 Feb 2025 | `raw/xwiki-16.10.0.json` | `packages/engines/between-queues/tools/extract-xwiki.py` | engine "90 tickets: 22 for developers only, 65 counted, 3 with no component"; server "the first screen on an empty site" |
| 4 tickets left out because they were Confidential that day (security lifted later), so the count matches the forum's 65 | `raw/xwiki-16.10.0.json`, `hiddenAtCut` | same | same |
| The filter word for word: `resolution = Fixed AND component != "Development Issues only" AND project in (XCOMMONS, XRENDERING, XWIKI) AND fixVersion in (16.10.0, 16.10.0-rc-1)` | `https://jira.xwiki.org/rest/api/2/filter/16837` | same | engine "the second queue is the filter the project saved, word for word" |
| The repair gives 0 missing, 0 in both, 68 in the release notes | the fixture | the app | engine "the repair takes the 3 tickets and nothing else" |
| Jira's own search agrees with the reader on 10 rules and 166 tickets of releases 17.4.6, 17.7.0 and 17.9.0 (4 have no component) | `raw/xwiki-jira-rules.json` | `extract-xwiki.py` | engine "the reader agrees with Jira: 10 rules, run by jira.xwiki.org itself" |
| 204 release filters on 421 public dashboards; 35 drop tickets today, 49 tickets in all | `raw/xwiki-release-filters.json` | `packages/engines/between-queues/tools/xwiki-release-filters.py` | engine "what happened next adds up" |
| 2,433 tickets fixed since the rule of 4 Mar 2025; 14 of them with no component | same | same | same |
| Today, 50 open tickets planned for coming releases: the developers only rule keeps 2, the release notes rule 46, and 2 are in neither (XWIKI-25516, XWIKI-25313); 2 + 46 + 2 = 50 | `raw/xwiki-open-neither.json` | `packages/engines/between-queues/tools/xwiki-open-neither.py` | the file's own `check` field |
| Still 23: the same 10 rules run again by the reader in the page, 10 of 10 the same keys | `raw/xwiki-jira-rules.json` | `apps/between-queues/static/page/src/parts.tsx` (`agreeRows`) | page "shows 10 rules on 166 real tickets" |

## The cost of one miss, and a second project (Potential Impact)

| Number | Raw file | How |
| --- | --- | --- |
| Red Hat AMQ Broker 7.14.0, run through the app: we paired Red Hat's public saved filter "7.14.0 Fixed Issues" (id 105698) with the opposite rule we wrote (documentation and testing work). 65 items, 34 on neither list, every one with no component. The repair, tested with Red Hat's own search, gives 0 missing and 0 in both | `raw/redhat-pair-2026-12-09.json` (6 requests, all HTTP 200, every key kept); the filter itself in `raw/public-filters-7-sites.json` | Read 9 Dec 2026 by `apps/between-queues/tools/public-run.ts` run 8 through the app's own check code; gallery 14 replays the same answers key by key |
| 75 days: XWiki 16.10.0 shipped 28 Nov 2024; XWIKI-22484 (Major), XWIKI-22627 (Major) and XWIKI-22649 (Blocker) were set by hand on 11 Feb 2025 | `raw/xwiki-miss-duration.json` | `https://jira.xwiki.org/rest/api/2/project/XWIKI/versions` (releaseDate) and each ticket's own record, read 9 Dec 2026; the day they were set by hand is the forum thread in SOURCES.md |
| Apache Hadoop: 24 of 267 tickets fixed in 2025 have no component | `raw/hadoop-2025-no-component.json` | `https://issues.apache.org/jira/rest/api/2/search`, anonymous, the two JQL totals in the file, read 9 Dec 2026 |
| 19 Apache projects that tag most tickets with a component: 1,789 of 10,252 fixed in 2025 have none (17.5%); 16 of the 19 have some; Spark 0 of 3,422 | `raw/apache-2025-no-component-30-projects.json` | 30 projects asked, anonymous `https://issues.apache.org/jira/rest/api/2/search`, maxResults=0, the two JQL totals per project, read 9 Dec 2026. 4 had no 2025 fixes on this Jira (LUCENE, ARROW, BEAM, PARQUET); AIRFLOW gave HTTP 400 (it left this Jira). Of the 25 left, the 19 where under half of the fixed tickets lack a component are counted, so a project that does not use components at all is not counted |
| Apache Hadoop open tickets: 1,234 have a component but no owner; 1,987 have a component but no fix version (of 3,004 open). HBase: 958 and 1,591 of 2,840 | `raw/apache-open-owner-and-version-empty.json` | anonymous `issues.apache.org/jira/rest/api/2/search`, maxResults=0, the JQL for each count is in the file, read 9 Dec 2026 |
| 7 more public Jira sites: 2,966 public saved filters read (Red Hat's first 2,000 of 5,286, all of the others); 73 exclude a value of component, labels, fixVersion or assignee with no empty guard (at most 40 counted a site, 6 more gave an error); 16 of them, on 5 sites, drop 3,227 tickets today, 492 of them open, counted per filter (a ticket two filters drop counts twice, as at Moodle). The Devpost text leaves Moodle out (its loss is closed tickets only): 14 filters on 4 sites, 3,059 tickets, 492 open | `raw/public-filters-7-sites.json` | `packages/engines/between-queues/tools/public-filter-scan.py`, anonymous, read 9 Dec 2026. Each filter's dropped tickets are the guarded filter's tickets with the field empty, less its own; every key is paged from Jira's own search (GET /rest/api/3/search/jql), none cut at the 2,000 key cap. On Moodle's "Filter for Community sites tickets" Jira's own counts agree: 10,740 as written, 10,824 guarded, 84 dropped. Jira's NOT ( ... ) gave 0 there, because it also leaves out an empty field |
| The app that checks queue coverage: Queue Coverage for JSM, ProfitSignal Labs, version 3.1.0, released 27 Oct 2026, 1 install, on its public listing page read on 10 Dec 2026 | `records/queue-coverage-page-2026-12-10.json` | One read of <https://marketplace.atlassian.com/apps/337462882/queue-coverage-for-jsm> with a browser, no sign in |
| Jira's own route misses the gap: on open HADOOP tickets (3,004), `component = common` 178, `component != common` 1,851, `NOT (component = common OR component != common)` 0, `component is EMPTY` 975 | `raw/builtin-route-not-hadoop-2026-12-09.json` | issues.apache.org, GET /rest/api/2/search, maxResults=0, anonymous, 9 Dec 2026 |
| The watch job's own log | `raw/daily-watch-log-dev-2026-12-10.txt` (the daily run), and `raw/hourly-watch-log-dev-2026-12-09.txt` (runs before version 7.31.0 made the watch daily) | `forge logs -e development --since 24h`, the lines of scheduledTrigger between-queues-watch, UTC |

## Moodle: an older read of open tickets only

This older read counted open tickets only, and found 0 dropped. The 7 site scan above also counts closed tickets: of Moodle's 4 unguarded filters (REAL-DATA section 9), 2 drop tickets there: 10039 and 10040 have the same rule and drop the same 84 tickets, none of them open; 10400 and 10043 drop 0 (`raw/public-filters-7-sites.json`). The Devpost text does not name Moodle, because its loss is closed tickets only.

| Number | Raw file | Script |
| --- | --- | --- |
| 61 public filters; 8 exclude a value of a field that can be empty; 4 guarded (10404, 10403, 10534, 28897), 4 not (10039, 10040, 10400, 10043) | `raw/moodle-public-filters.json` | `packages/engines/between-queues/tools/moodle-filters.py` |
| 0 open tickets dropped today | same | same |

## The Atlassian Community

| Number | Raw file | Script | Test |
| --- | --- | --- | --- |
| 10 threads, picked by hand from web searches for the `!=` and `NOT IN` trap; every rule in them run | `records/community-threads-index.json` (link, title, day read, our counts). The post text is not in any file we ship: Atlassian's Community terms (https://www.atlassian.com/legal/community-platform-terms-of-use, sections 1 and 9) do not let us copy posts | `apps/between-queues/tools/community-rules.py` (in the private repository, not in the public copy) | |
| 8 of 11 rules askers posted lose or misplace tickets; 6 of 13 answers are wrong, 6 right, 1 unreadable (`membersOf()`) | `records/community-checked.json` and `raw/community-checked.json` (each rule as run, with the app's answer; in this judging pack, and left out of the public copy) | `apps/between-queues/tools/community-check.ts` (in the private repository, not in the public copy) | `packages/engines/between-queues/test/community.test.ts` (11, on rules we wrote with the same shapes) |
| All 9 threads whose rules ran are a two way split | same | same | same |

The rule by rule table is REAL-DATA.md, section 5.

## Atlassian's own issue

JRACLOUD-23030: 199 votes, 143 watchers, Gathering Interest, opened 15 Nov 2010. Read through `https://jira.atlassian.com/rest/api/2/issue/JRACLOUD-23030`. The server twin, JRASERVER-23030, is closed as Won't Do (131 votes).

## The public Hadoop week (under Explore)

| Number | Where |
| --- | --- |
| 10 tickets; 4 in neither queue with the example rules | REAL-DATA.md, section 6 |
| "Add OR is EMPTY" puts HADOOP-16300 in both queues; a listed queue puts HADOOP-16303 (two components) in both | REAL-DATA.md, section 3; stills/19-second-trap.png |
| 977 open Hadoop tickets fall through a split by "common"; 421 open bugs have no component. Three reads of open Hadoop tickets on 9 Dec 2026, hours apart, gave 977 (of 3,002, the app's own run), 976 (421 + 555, of 3,004) and 975 (of 3,004, Jira's `component is EMPTY`), as tickets were fixed or given a component between the reads. | REAL-DATA.md, sections 1 and 6; `raw/builtin-route-not-hadoop-2026-12-09.json` |
| 89 of 105 pairs on 22 public projects drop open tickets. We built these pairs ourselves, one per project and field, so this shows how often the trap bites when someone splits that way, not how many teams do | REAL-DATA.md, section 1 |
| Jira's own answer for each rule on those 10 tickets | `raw/hadoop-week-jira-rules.json`, REAL-DATA.md section 7 |

## The product itself

| What | Where |
| --- | --- |
| The filter edit guard | stills/22-filter-edit-guard.png; server test "the guard: a filter edit runs the saved checks that read it, at once"; manifest trigger `avi:jira:updated:filter` |
| The Rovo agent, live | `records/rovo-live-answer-2026-12-09.md` and its picture: "Run my saved checks" on the development site, 9 Dec 2026 about 19:02 UTC, the BQL check failing on BQL-1, 2, 3 and 5 |
| The daily run, live | TEST-RUN.md and LIVE-WRITE-UNDO.txt; still 14 is the record the daily run stored |
| Live write and undo | the same files: 0 missing, undone, 4 missing again |
| A set of 3 queues, checked and repaired | stills/20-queue-set.png and stills/21-queue-set-repaired.png; engine "a queue set is repaired"; server "the set repair is tested first" |
| Step 1 on your own filters | stills/18-opens-on-your-own-filters.png |
| Tests, per file | TEST-RUN.md |

## The filter edit guard, live on the development site (9 December 2026)

| What | Proof | Test |
| --- | --- | --- |
| A filter edit in Jira runs the saved check within 2.4 s: edit saved 3:16:22 PM UTC (to the second), run started 3:16:24.380 PM UTC (the edit time from Jira's filter page; the run's start time from the log) | `raw/forge-logs-dev-2026-12-09.txt`: `guard site: {"filter":"10316","checked":1,"warned":0,"at":"2026-12-09T15:16:24.380Z"}` | server "the guard: a filter edit runs the saved checks that read it, at once" |
| The filter is private, as Jira makes new filters, so the app cannot read it; the run uses the rule Jira's event carries | first run: live card badge "Passed" with ", on the edit" at 10:21 AM site time | server "a private filter, as Jira makes them" |
| Edit back in Jira's own filter page: the badge "Failed" with ", on the edit", the tickets not made yet, the struck through words | first run, 10:27 AM site time (15:27 UTC; taken before the watch became daily, so the Saved checks line in the frames is the older one): `film/guard-live/01.jpg` to `09.jpg`, `film/guard-live/guard-live-2m10.mp4` | same |
| A filter edit run on the BQL pair, 10 Dec 2026 on version 8.7.0: the filter "BQL every other label" repaired at 3:01 PM site time (badge "Passed" with ", on the edit"), set back to `project = BQL AND labels != common` at 3:02 PM (badge "Failed" with ", on the edit", 4 of 4 remembered tickets named, and the kind of ticket not made yet the edit drops). A ticket made after the save is named only after Jira's permission check clears it for the owner: shown by the server tests, not in this picture | `stills/30-live-filter-edit-caught.png`; log `{"filter":"10319","checked":1,"warned":0,"at":"2026-12-10T20:01:40.216Z"}` then `{"filter":"10319","checked":1,"warned":1,"at":"2026-12-10T20:02:30.566Z"}` in `raw/forge-logs-dev-2026-12-10-filter-edit.txt` | server "names a ticket made after the save ... only if the owner may see it" and "when Jira will not say who may see the new tickets" |

## The first screen, live on the development site (still 24)

| Number | Raw file | How |
| --- | --- | --- |
| 10 tickets, 4 missing, 0 in both: BQL common 2, BQL every other label 4, BQL-1, BQL-2, BQL-3, BQL-5 between | `raw/live-first-screen-jira-labels-2026-12-09.json` | Jira's own search as the signed in person, 4:45 PM UTC. The still was retaken on 9 Dec 2026 on version 7.24.0 (it is the same picture as still 34 and gallery 10): the same 10 tickets, 4 missing and the same 4 keys. The first open, seconds after "Add sample tickets", counted 9: Jira's search had not yet listed BQL-5. A reload a minute later counted all 10 |
| Version 6, before option C: 11 tickets, 5 missing on the component sample in BQ | `raw/live-first-screen-jira-2026-12-09.json` | kept as the record of that run |

## Other Marketplace apps (How it differs)

The rows below, with their install counts and card words, come from the first search by hand on the public Marketplace site on 10 December 2026, about 1:30 AM Jamaica time, filters Jira and Cloud, first page only (`records/marketplace-hand-search-2026-12-10.md`). The second search the same day, pages 1 to 3 for 8 more sets of search words (`records/marketplace-hand-search-3-pages-2026-12-10.md`), found 5 of these apps again: Queue Coverage for JSM, DriftGuard, Smart Filter Manager for Jira, Filter History for Jira and Filter Hygiene. Three rows come from the first page only: JQL Stabilizer for Jira, Enhanced Search for Jira and JQL Search Extensions for Jira. Words in quotes after "card:" are the summary line the app's card showed; the rest is in our words. It is what those pages showed that day, not a full survey.

## A number field (Innovation)

`"Story Points" < 5` and `"Story Points" >= 5` on the public sprint 4: every ticket with no estimate is in neither queue. Test: presentation "a third kind of rule: a split on a number field".

## No project or component permission (version 7)

| What | Test |
| --- | --- |
| The manifest has no `write:project`, `delete:project`, `write:project.component`, `delete:project.component`, `manage:jira-project` or `manage:jira-configuration` scope, and no code builds a project or component route | `apps/between-queues/test/scopes.test.ts` |
| Every server test fails if its code path makes, changes or deletes a project, or makes a component | `apps/between-queues/test/server.test.ts`, the `afterEach` guard |
| "Add sample tickets" refuses a project that has any ticket not on its own list, and writes nothing | server "refuses a project that already holds tickets, and writes nothing to it" |
| "Remove the sample" deletes only what is on its list and still as it left it; the project, a ticket someone added, a renamed ticket and a filter that lost its mark stay | server "remove deletes only the tickets and filters in its own ledger..." |
| Without "Delete work items", it removes the filters, keeps its list and says to move the project to the trash | server "when Jira will not let the person delete work items..."; seen live on 9 December 2026: "Removed 2 items. Could not remove: 10 ... Jira does not let you delete work items in project BQ." |
| "Let go of the sample, keep its tickets" is offered only after Jira refused a delete; it deletes and writes nothing, names every ticket that stays and a search for them, and frees the site for a new sample | server "when removal is refused, the person can let go of the sample..." and "letting go is offered only when Jira refused a delete"; seen live on 9 December 2026 on the development site one-atlas-jxyk.atlassian.net: "The app no longer tracks the sample in project BQ. Its 10 tickets stay in Jira: BQ-1, ... BQ-10." |
| Research and the options weighed | `records/sample-without-project-scopes.md` |

## A whole service desk (still 28)

| Number | Raw file | How |
| --- | --- | --- |
| Facilities: 21 open requests; team queues Questions for facilities 0, AMER Team 0, EMEA Team 0, APAC Team 0, Maintenance Requests 5; 16 in no team queue | `records/v7-desk-coverage.json` | The app on the development site as the signed in person, 9 December 2026, 4:25 PM UTC; the same lists read again from `/rest/api/3/search/jql` gave the same 16 keys, and each count matches Jira's own queue count |
| Facilities, 10 Dec 2026 on version 8.2.0: Jira's own NOT search for open requests no team queue takes gives 14 of 14 and leaves out FAC-183 and FAC-247; the app names all 16 and its one queue repair leaves 0 in no queue and 0 in two (gallery 17; the Jira side is three strips of one screen, names cut out). Why 14 and 16: Jira's own search `region is EMPTY` returns exactly FAC-247 and FAC-183, read live by the project lead at about 1:15 PM, and `region is not EMPTY` returns the other 14; Jira's `NOT` never matches an empty field, so it drops those 2, the empty field trap. On this test desk the 3 region queues hold 0 open requests, so most of the 16 fall out because no region queue matches them | `raw/desk-not-search-dev-2026-12-10.json` | Read live by the project lead, signed in; the REST count agreed (approximate-count 14). Nothing saved, no write |
| Catch-all and personal queues left out; a partial read names nothing | | server "a service desk: open requests that no team queue shows" (5 tests) |

## Moved from the write-up: real teams, real filters

| Where | What we read | What it shows |
| --- | --- | --- |
| XWiki, jira.xwiki.org | Filter 16837 and 204 release filters on public dashboards | 3 fixed bugs missing from one release; 35 filters miss 49 tickets today |
| XWiki, after its rule | Every ticket fixed since 4 Mar 2025 | 14 of 2,433 have no component |
| XWiki, the cost of one miss | Release 16.10.0 and its 3 tickets | Shipped 28 Nov 2024; out of the release lists for 75 days, until 11 Feb 2025 |
| Apache Hadoop, issues.apache.org | Every ticket fixed in 2025 | 24 of 267 have no component |
| XWiki, open tickets today | The release notes rule on the 50 open tickets planned for coming releases | 2 have no component, so they are in neither queue: XWIKI-25516 and XWIKI-25313 |
| Atlassian, jira.atlassian.com | JRACLOUD-23030 | "Not equals operator (!=) excludes results with empty values in JQL", 199 votes |
| Atlassian Community | 10 threads, every rule posted in them | 8 of 11 rules askers posted lose or misplace tickets; 6 of 13 posted fixes are wrong too |

How the Community numbers were sampled: we picked the 10 threads by hand from web searches for the `!=` and `NOT IN` trap, then ran every rule posted in them, with none left out. They are threads where someone already had a problem, so the share is how often a posted rule or fix is wrong, not how many teams have the leak. The XWiki numbers are every public release filter and every planned open ticket, not a pick.

A maintainer set the 3 components by hand the day the forum post came in, and on 4 March 2025 the team wrote a rule that every ticket gets a component. That is the cost of a ticket in neither queue: a fix nobody announces, a request nobody answers, a bug nobody triages.

## Moved from the write-up: permissions, and why

| Permission | Why |
| --- | --- |
| Read Jira work, users, service desk queues | The check, as you |
| Read filters and JQL | Forge's filter edit event, so a saved check runs the moment its filter changes |
| Write Jira work | A repair you confirm into a saved filter you own, and the sample's 10 tickets and 2 saved filters |
| App storage | Your saved checks and settings |

The app cannot make, change or delete a project or a component. To try it with no queues of your own, make an empty project in Jira (Spaces, Create space), choose it in the app, and press "Add sample tickets". It adds tickets only to a project with no tickets in it, so it never writes into a team's real project. "Remove the sample" deletes only the tickets and filters on its own list. If Jira does not let you delete work items there, it removes the filters and tells you to move the project to the trash. A test fails if a project or component permission comes back into the manifest (`apps/between-queues/test/scopes.test.ts`).

The filter edit run and the daily run work as the app, because no person is signed in then. So they name a ticket outside the saved check only after Jira's own permission check (POST /rest/api/3/permissions/check) says the person who saved it may see it. If Jira does not answer, they name none. No outside or paid service is called.

## Moved from the write-up: which pictures are live

| Pictures | Where the numbers come from |
| --- | --- |
| Gallery 02, 03, 10, 12, 12b, 13, 15, 16, 16b and 16c, still 37 (Jira's own search for neither filter on the gallery 16 pair, no work items, 10 Dec 2026, 2:55 PM), stills 38, 39 and 40 (the gallery 16 pair on 8.7.0: 0 missing at 2:54 PM, BQL-12 made at 2:55 PM, 1 missing at 2:57 PM, and Jira's own search finding BQL-12), gallery 16d, stills 32, 33 and 34 (Jira's own NOT search, Jira's `labels is EMPTY` search and the app, on the same pair, 9 Dec 2026), the service desk picture (still 28), still 14, still 24, still 29 and still 31 (labels sample on project BQL: still 14 is the Saved checks tab after the first daily run, its BQL card under the check on project BQ; still 24 is the first screen, still 29 is after one press on "Preview the repair", and still 31 is the Check page before that press, with "Preview the repair" as its one filled button), the filter edit run's frames in `film/guard-live/` (component sample on project BQ, first run, 10:27 AM site time, 15:27 UTC), and stills/30-live-filter-edit-caught.png (the filter edit run on the BQL pair, 10 Dec 2026, 3:01 PM and 3:02 PM site time) | Live Jira: our development site, read as the signed in person. Jira's own search gave the same keys in the same minute |
| The reader table in Help | Jira's own answers at jira.xwiki.org, recorded, run again by the reader in the page |
| Every other gallery picture, the repair, guard and first screen stills, and the state stills | The stand-in page: the page build that runs the real check code with no Jira, on bundled public data (the XWiki release, the Hadoop week, the public sprints), and Red Hat's recorded answers (gallery 14). Gallery 00, 00b, 01, 04 to 09, 11 and 14 are stand-in pictures. Still 22 is the stand-in page's own edit run on the labels sample (project BQL), not the live run on project BQ, which is gallery 02 and the film frames |

## How we searched the Marketplace (moved from the write-up)

On 10 December 2026, about 1:30 AM Jamaica time, we first searched the public Marketplace by hand, filters Jira and Cloud, first page only: by words for `queue coverage`, `filter overlap`, `missing issues filter`, `saved filter audit`, `filter change monitor` and `JQL gap`, and by name for the apps we compare with (`records/marketplace-hand-search-2026-12-10.md`). One app checks queue coverage: Queue Coverage for JSM. Three are near for saved filters: DriftGuard (board and saved filter changes), Filter History for Jira (version history for saved filters) and Filter Hygiene (filter clean up, with a check before a change). On those first pages no app's name or summary says it tests a repaired rule on the same tickets, or names the tickets that reach neither of two queues or both. It is what those pages showed that day, not a full survey.

On 10 December 2026, about 11:55 AM to 12:05 PM Jamaica time, the project lead read pages 1, 2 and 3 for each of 8 more sets of search words, filters Jira and Cloud, 18 tiles a page: 432 tiles, with repeats (`records/marketplace-hand-search-3-pages-2026-12-10.md`). The words were `unassigned tickets queue`, `queue coverage`, `JQL filter gap`, `tickets not in any queue`, `filter audit`, `JQL validator`, `saved filter monitor` and `service desk queue audit`. Each tile was read for its name, maker and summary line; one full listing was read, Queue Coverage for JSM. Queue Coverage for JSM is the only app found that finds requests in no queue. Its highlights name no repair, no test of a repair and no prediction for requests not made yet, and it works on service desk queues only. The filter tools found were Smart Filter Manager for Jira, Filter Catalog, Filter Hygiene, Advanced Filter Manager for Jira, Filter History for Jira and DriftGuard: clean up, management, history or change warnings. In the 432 tiles, no app says it builds a repaired rule, tests it on the same tickets, or predicts where tickets not made yet will land. An app whose summary line hides such a feature could be missed. This is a hand search of the first 3 pages, not proof that no such app exists.

On 10 December 2026, about 4:05 PM to 4:25 PM Jamaica time, the project lead read pages 1, 2 and 3 for 8 more search words aimed at the prediction and the tested repair: `filter overlap`, `queue overlap`, `JQL test`, `JQL simulator`, `filter coverage`, `JQL analyzer`, `ticket routing rules` and `issues missing from filter` (`records/marketplace-hand-search-prediction-words-2026-12-10.md`). That is 24 pages, 432 cards and 306 different apps. Three full listings were read: JQL Contract Tests for Jira, Queue Router for JSM and RoutingDrift. With the second search: 16 search words, 48 pages, 864 cards with repeats. We read the first 3 pages for 16 search words (864 cards) and 4 full listings. None says it reads two queue rules together, names a kind of ticket not made yet, or tests a repaired rule on the same tickets. The closest, JQL Contract Tests for Jira, tests one filter against tickets you name. This is not proof that no such app exists.

## Every tool and way we compared (moved from the write-up)

The Marketplace rows come from three hand searches on 10 December 2026. The first search read page 1 of the results (`records/marketplace-hand-search-2026-12-10.md`). The second search read pages 1 to 3, for other search words (`records/marketplace-hand-search-3-pages-2026-12-10.md`). The third search read pages 1 to 3 for 8 more search words aimed at the prediction, and 3 full listings: JQL Contract Tests for Jira, Queue Router for JSM and RoutingDrift (`records/marketplace-hand-search-prediction-words-2026-12-10.md`). JQL Stabilizer for Jira, Enhanced Search for Jira and JQL Search Extensions for Jira come from the first page only. Words in quotes after "card:" are the card's summary line; the rest is in our words. The write-up keeps three in its Innovation table: the nearest by our reading of those pages.

| | What it does | What is missing |
| --- | --- | --- |
| Queue Coverage for JSM, ProfitSignal Labs (Marketplace, 1 install) | Its card: "Find active service requests outside your selected operational queues". Its listing page, read on 10 Dec 2026 (`records/queue-coverage-page-2026-12-10.json`): up to 200 visible requests against 1 to 10 queues you pick, with exclusions and a CSV | Service desk requests only, and a count you run by hand. It says a request is outside, not which rule drops it. No repair, no prediction for new requests, no daily run, no saved filters or software projects. The difference on one desk: gallery 12 and 13 |
| DriftGuard, Board and Filter Drift Monitor for Jira, ArdSaor (Marketplace, 1 install) | Its card: "Catch risky Jira board and saved-filter changes before teams lose trust". In our words: it watches changes to boards and saved filters | Its card does not say it checks a changed filter against its partner queue, names the tickets that now fall between, or gives a repair |
| Smart Filter Manager for Jira, TechLead (Marketplace, 9 installs) | Its card: "Find invalid, duplicate, and orphaned Jira JQL filters in seconds." In our words: it checks filters one at a time for faults | Its card does not say it compares two filters with the scope they split |
| JQL Stabilizer for Jira, RELMOS AG (Marketplace, 2 installs) | Its card: "Prepare your own Jira filters for custom field renames". In our words: it gets one filter ready for a field rename | Its card does not say it compares two queues with each other |
| Enhanced Search for Jira (JQL & Subqueries), The Adaptavist Group (Marketplace, 898 installs) | In our words, from its name: more ways to write one search, with subqueries | A stronger way to write one rule. Its card does not say it checks what two rules leave out |
| JQL Search Extensions for Jira, Appfire (Marketplace, 3.7k installs) | Its card: "Unleash the power of JQL extensions. Discover new ways to search Jira, create reports and automate workflows" | More ways to search. Its card does not say it compares queues or names missing tickets |
| Filter History for Jira, srcplugins (Marketplace) | In our words, from the hand search: version history for saved filters | Not on its card, as we read it: comparing two filters or naming the tickets between them |
| JQL Contract Tests for Jira, ProfitSignal Labs (Marketplace, listing read in the third search) | In our words, from its listing: you list up to 50 issue keys that one saved filter must include or exclude, with an optional exact count, and check the filter or a candidate query by hand. Its listing says "No scheduled monitoring, alerts, Jira writes, AI" | It checks one filter against tickets that already exist and that you name. It does not read two queues together, cannot name a ticket not made yet, builds no repair and watches nothing |
| Queue Router for JSM, RiverHub (Marketplace, listing read in the third search) | In our words, from its listing: ordered routing rules on request type, a portal field or priority set the assignee and priority, with a preview and a dry run | It sets fields on requests. It does not read queue rules or say which requests no queue shows |
| RoutingDrift, TechnofyStore (Marketplace, listing read in the third search) | In our words, from its listing: open requests whose label does not match the expected component | One fixed check, label against component; not queue rules |
| Filter Hygiene, ArdSaor (Marketplace, 1 install) | In our words, from the hand search: filter clean up, with a check before a change | Not on its card, as we read it: comparing two filters or naming the tickets between them |
| Jira's own search: `scope AND NOT (first OR second)`, or the same in a scheduled Automation rule | Lists what neither queue takes, in one query | Wrong on the very tickets that leak: `NOT` drops empty fields too. On open Hadoop tickets it gives 0; the app finds 977 (the row on the 977 open Hadoop tickets above explains the other reads that day). A scheduled rule runs on its timer, not when a filter is edited |
| By hand: two searches and a compare | Run both filters, export the keys, compare them with the project | Once, if you think to do it. No pairs found for you, no reason, no fixed rule |
| Between Queues | Finds the pairs, names the tickets, writes and tests the repaired rule, checks and repairs a whole service desk, catches a filter edit at once and runs once a day | Up to 5,000 tickets a run |

## Jira's own NOT search, and the prediction, live (round 38, 9 December 2026)

Read on the development site with Jira's REST search as the signed in person, all HTTP 200, before the pictures were taken.

| Query on project BQL (10 tickets, all unassigned) | Jira's answer | Picture |
| --- | --- | --- |
| `project = BQL AND NOT (labels = common OR labels != common)` | 0 | still 32, gallery 15 |
| `project = BQL AND labels is EMPTY` | 4: BQL-1, BQL-2, BQL-3, BQL-5 | still 33 |
| Between Queues on saved filters "BQL common" and "BQL every other label" | 10 tickets, 4 missing, 0 in both | still 34, gallery 15 |

Gallery 16 and 16b were retaken in round 40 (10 December 2026, version 8.1.0) on two label filters. These counts are the app's own, each saved filter run through Jira's search as the signed in person, as the picture's last line says:

| Saved filter | Rule | Tickets | Picture |
| --- | --- | --- | --- |
| "BQL code labels" | `project = BQL AND labels in (common, test, util, "fs/s3", docs)` | 5 | gallery 16 |
| "BQL triage" | `project = BQL AND (labels is EMPTY OR labels in (security, build))` | 6 | gallery 16 |
| Both together | 11 tickets, 0 missing, 0 in both; one kind not made yet falls between: a ticket with a label not named in either rule | | gallery 16 |
| "BQL triage", repaired with the first queue kept | `project = BQL AND (labels not in (common, test, util, "fs/s3", docs) OR labels is EMPTY)`: 5 and 6 again, 0 missing, 0 in both | | gallery 16b |

They are two throwaway saved filters, deleted after the pictures. The button that writes the filter was not pressed. The assignee pair of round 38, unassigned and my work, is no longer shown: since round 40 the app counts a ticket someone else owns under a `currentUser()` rule as in that person's own copy, so that pair predicts nothing.

## Limits in full

The write-up's Honest limits are short; this is each limit with its detail.

- Fair use: the app meters its own compute at 500 GB seconds a month per site. Past that, every count stops with "Monthly fair use reached. Counting resumes next month.": Check, the repair, the check of 3 to 6 queues, service desks, saving a check, Run again, the Rovo agent and the MCP tools. The page still opens, and you can still change Settings, delete what you saved, undo a write and remove the sample. The first screen still shows the saved snapshot: the page counts it itself, with no server run, and says so. The daily run and the filter edit run stop too: each card they would have checked says "Not run: this site's monthly fair use is used up. It runs again next month."
- No outside team runs it yet. The size of the problem comes from public trackers (the tables above).
- The repair cannot help when the field is not on the ticket's work type. On Jira Software Cloud's public tickets, the pair `priority = High` and `priority != High` still leaves 161 missing after the repair, because those work types have no priority field. The preview shows the 161 and says "The repair still misses 161 tickets" (REAL-DATA.md, section 3).
- It writes in two places only. A repair goes into a saved filter you own, after you confirm. The sample adds 10 tickets and 2 saved filters, and only into an empty project you make; "Remove the sample" takes them out again. A service desk gets the new queue's rule to copy, since the app cannot make a queue.
- Predictions cover any field compared with a value, a number, `currentUser()` or a function that gives a set of values such as `iqlFunction()` (each function is read as its own set), and the built in kinds of priority, component, labels and fix version. For a text search the app says it could not read the rule. A rule with `currentUser()` is a personal queue: a ticket someone else owns that it would take in that person's own copy is not counted as falling between, and the table says "seen in the owner's own copy".
- The scan pairs filters that share a project clause. Two queues on different projects are not paired.
- The service desk check reads up to 12 team queues in one run, and a check reads up to 5,000 tickets a run.
- A set repair rewrites the "everything else" queue. If two of the other queues overlap, it names those tickets and leaves those queues as written.
- The XWiki first screen is the release as it was on 11 Feb 2025. Dates, copies and reads of every public data set are in SOURCES.md.
- A saved check runs when you save it, and again the moment one of its saved filters is edited. Anything else, such as a service desk queue edit, waits for the daily run. The daily run takes saved checks and saved service desks in turn, about 7 a run. On a site with 200 saved checks, each one has its turn about once in 29 days. The first daily run on our development site checked 3 in 8.1 seconds (TEST-RUN.md).

## Criteria in full

Since round 41 the criteria block at the top of the write-up has no file names or picture numbers. This is the detail behind each line.

- Technological Implementation: the reader matches Jira's own search for 10 of 10 rules on 166 real XWiki tickets (`recorded-jira.test.ts`, Help's first table, still 23). On a service desk it reads Jira functions such as `iqlFunction()` as a set of values, so the prediction covers Assets fields too. A filter edit runs the check at once (gallery 02, live). The daily run starts no new check after 20 seconds and goes on the next day from the first check it did not reach; the first daily run on our development site checked 3 in 8,135 ms (TEST-RUN.md), and a test with 200 saved checks from 10 people shows 7 checks a run and every check reached after 29 runs (TEST-RUN.md, the paragraph on the daily run at scale).
- Design: three tabs, Check, Saved checks and Settings, and a Help link. Under the result one quiet More row holds three links: your own filters, a service desk, and Try an example. A saved check runs on save; while the repair is not used yet its card says "Saved. Not fixed yet" in amber (still 03). A daily run or a filter edit run that fails is red (gallery 03, live). A count Jira could not finish shows one button: "Try again", or "Pick two other queues" when a saved filter is gone (stills 26 and 27).
- Potential Impact: Red Hat AMQ Broker 7.14.0, Red Hat's public saved filter "7.14.0 Fixed Issues" paired with the opposite rule we wrote (documentation and testing work): 34 of 65 items on neither list, and the repair, tested with Red Hat's own search, gives 0 (gallery 14). Apache Hadoop, `component = common` and `component != common` on open tickets: Jira's own `NOT (first OR second)` search says 0; the app finds 977 (the row on the 977 open Hadoop tickets, near the top of this file).
- Innovation/Idea: the prediction is live in gallery 16 and 16b and on the stand-in page in gallery 00b and 11; Jira's own `NOT` search beside the app is gallery 15, live. Since round 42 the fair baseline is beside it: Jira's own search for the empty field, `project = BQL AND labels is EMPTY`, finds the same 4 tickets (live still 33, in gallery 15b with the app's tested repair from live still 29). Since round 43 the case with nothing to find is beside the prediction: on the pair of gallery 16, Jira's own search for tickets in neither filter says "There are no work items here yet" (live still 37, taken by the project lead at 2:55 PM on 10 Dec 2026), while the app still names a ticket not made yet that falls between them (gallery 16c). Since round 44 it comes true live; the pictures were retaken on 8.7.0 in round 45: on the pair of gallery 16, 0 missing at 2:54 PM (still 38); BQL-12 made at 2:55 PM with the label perf; 12 tickets, 1 missing, BQL-12 at 2:57 PM (still 39); Jira's own search for neither rule finds BQL-12, 1 of 1 (still 40); together in gallery 16d. BQL-12 stays on the site, so later BQL pictures read 12 tickets. That search needs you to know which field is empty and to write one search for each field; it writes no repair, tests none and says nothing about tickets not made yet. The usual fix going wrong, "add OR is EMPTY" putting a bug in both queues, is gallery 07.
- Presentation: live pictures are gallery 02, 03, 10, 12, 12b, 13, 15, 15b, 16, 16b, 16c, 16d and 17; the stand-in page, which runs the same check code on stored data with no Jira, made gallery 00, 00b, 01, 04 to 09, 11, 14 and 18. Since round 41 every stand-in picture is taken with Presentation view off, the view a judge sees after install.
- Design, since round 42: a screen has at most one filled button. Run again, on a saved check and on a saved service desk, is never filled; on the Saved checks tab only the first failing check's Preview the repair is filled; Run these rules is never filled (`one-filled-button.test.ts`). The picture tools count the filled buttons on every stand-in screen by their dark fill, and each live picture is counted by eye (`docs/reports/between-queues/receipts/filled-buttons.json`). On main before the change the count found still 20 with two, and the live still 26 had two; still 26 and gallery 13 were taken again live on 8.3.0. The Check two of my queues panel, as it opens, had two (the sample button and Check these queues, found live on 8.3.0); no picture shows that panel, and the count now covers it: the sample button is filled until both queues are picked, then Check these queues is. Gallery 18 shows a first use with no help, from the first screen to Passed, in four screens of the stand-in page.
- Presentation, since round 42: the write-up and the guide give one step count, the step bar's, 4 since round 44 (Use this repair is step 4 in the app); the install address is written once, at the end of each file; the first picture comes right after the opening paragraph (`first-screen.test.ts`).
