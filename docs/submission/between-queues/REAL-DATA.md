# Between Queues on real public Jira data (read 9 Dec 2026)

Two questions, measured on real public Jira sites with Jira's own search, no sign in:

1. How often does a queue pair of one value and every other value drop tickets, on fields other than the owner?
2. Does the app's own check find those tickets, and does its repair close the gap?

Every number below has a raw file and the script that made it. The raw answers are in `raw/` in this folder. The Community
posts are not copied (see section 5). One file is left out and kept
only in the code repository's `docs/reports/between-queues/real/`: `rules-in-the-wild.json`, the full GitHub search
answer, because it is mostly other people's words. The scripts are in `apps/between-queues/tools/` and `packages/engines/between-queues/tools/`.

## 1. The leak on 5 public Jira sites, 22 projects, 5 fields

For each project's open tickets (`project = P AND resolution = Unresolved`) and each field, the first queue is the
field's most common value in the newest 100 tickets (`F = X`) and the second queue is "everything else"
(`F != X`). Jira counted each queue, the overlap, the empty tickets, and the same after the app's repair
(`F != X OR F is EMPTY`). 758 requests, 757 answered 200 (one sample page on jira.mongodb.org DOCS answered 400;
that project is left out).

| Field | Pairs | Pairs that drop tickets | Median share of open tickets dropped | Dropped in total | Dropped after the repair |
| --- | --- | --- | --- | --- | --- |
| component | 22 | 22 | 16% | 24,892 of 93,549 | 0 |
| labels | 22 | 22 | 76% | 62,013 of 93,549 | 0 |
| fixVersion | 17 | 17 | 97% | 54,618 of 65,688 | 0 |
| assignee (top owner / everyone else) | 22 | 21 | 83% | 65,647 of 93,549 | 0 |
| priority | 22 | 7 | 0% | 20,497 of 93,549 | 20,334, in 5 pairs (see 3) |

So 89 of 105 real pairs drop tickets, and 82 of the 83 pairs on component, labels, fixVersion and assignee do. In
100 of 105 pairs, the dropped count equals the count of tickets where the field is empty, ticket for ticket. No pair
counted a ticket twice: with one field and one value, a ticket cannot match both `= X` and `!= X`.

Sites: issues.apache.org/jira (KAFKA, SPARK, HIVE, FLINK, CASSANDRA, HBASE, CAMEL, HADOOP), jira.atlassian.com
(JRACLOUD, JSWCLOUD, CONFCLOUD, JSDCLOUD, JRASERVER), jira.mongodb.org (SERVER, JAVA, PYTHON), jira.mariadb.org
(MDEV, CONC, MXS), jira.xwiki.org (XWIKI, XCOMMONS, XRENDERING). For assignee the saved query text says
"top assignee" instead of the person's name.

What this does not show: these are pairs built the way a team would split by a field, not queues these teams saved.
Public sites do not let anyone without a sign in read saved filters (`/rest/api/2/filter/{id}` answered 400 "not
available to you" on 4 ids at issues.apache.org, `raw/apache-filter-read-anonymous-2026-12-09.json`).

Raw: `leak-survey.json` (every request, status and count). Script: `tools/leak-survey.py`.

## 2. The app's own check, end to end, on 8 real projects

The same `queueCheck` and `repairPreview` the page, the Rovo agent and the MCP tools call, with a reader for a
public site in place of Forge's. It read every ticket key, page by page, then checked the repaired rule the same way.

| Site and pair | Open tickets | Queue 1 | Queue 2 | Missing | Missing after the repair |
| --- | --- | --- | --- | --- | --- |
| Apache Hadoop: `component = common` / `component != common` | 3,002 | 178 | 1,847 | 977 | 0 |
| Apache Cassandra: `component = "Feature/SAI"` / `!=` | 3,371 | 35 | 2,824 | 512 | 0 |
| Apache Camel: `fixVersion = 4.25.0` / `!=` | 707 | 372 | 121 | 214 | 0 |
| MariaDB MDEV since 2024: `component = Replication` / `!=` | 4,089 | 393 | 3,279 | 417 | 0 |
| MariaDB Connector/C: `labels = performance` / `!=` | 179 | 4 | 12 | 163 | 0 |
| MongoDB Java driver: `component = Observability` / `!=` | 595 | 6 | 437 | 152 | 0 |
| XWiki: `component = "Development Issues only"` / `!=` | 4,020 | 415 | 3,384 | 221 | 0 (second run) |
| Jira Software Cloud: `priority = High` / `priority != High` | 162 | 1 | 0 | 161 | **161** |

The app named every missing ticket by key; the raw file keeps the first 5 keys of each run (for example HADOOP-20121, CASSANDRA-21938, CAMEL-28175) and every count.
On XWiki the first run lost one page read to the network; the app said "Not counted to the end." and gave no
number, as designed. The second run counted it to the end. Both runs are kept.

Raw: `public-run.json`, `public-run-xwiki-again.json` (results plus every page request). Script:
`tools/public-run.ts`.

## 3. Where "add OR is EMPTY" is not enough, and the app shows it

**A field that is not on the ticket's work type.** On jira.atlassian.com, Suggestion tickets have no priority field
at all. Jira matches them with no priority rule: not `= Low`, not `!= Low`, not `is EMPTY`. Measured on JRACLOUD:
5,931 open Suggestions on 9 Dec 2026 (`raw/jracloud-suggestion-priority-2026-12-09.json`; an earlier read the same day gave 5,923), and `project = JRACLOUD AND resolution = Unresolved AND issuetype = Suggestion AND
(priority = Low OR priority != Low OR priority is EMPTY)` counts 0. The usual advice, and the app's repair, still
drops them. The app does not assume its repair works: it runs the repaired rules on the same tickets, so here the
preview shows "161 missing" after the repair (JSWCLOUD row above) and the page says the repair still misses them.

**A rule with more than one part.** For `assignee = currentUser() OR priority = Highest` against
`assignee != currentUser() AND priority != Highest`, the quick fix (add `OR assignee is EMPTY OR priority is EMPTY`
at the end) puts tickets in both queues, for example one with no owner and priority Highest. The app checks the
quick fix on every kind of ticket and says so on the repair preview; its own repair ("every ticket the kept rule
leaves out") counts none twice. Tests: `packages/engines/between-queues/test/relate.test.ts` ("when the usual quick
fix is wrong") and `apps/between-queues/test/server.test.ts` ("the repair preview also says when the usual quick fix
would count tickets twice").

## 4. How people write these rules in public code

Sections 1 and 2 count tickets. This one counts rules. I searched public GitHub code for negative JQL on each
field (`"AND component !="`, `"AND labels not in"`, `"assignee != currentUser"` and the like; read
2026-12-09 03:45 UTC, 790 files, read only through the GitHub API). I kept only lines that read as JQL (an upper
case AND or OR plus a project clause, ORDER BY, currentUser() or a similar JQL word) and dropped the same line
copied into forks: 109 lines. Then the app's own rule reader (`dropsEmpty`, the same code the app uses) read each
line: does this rule take a ticket with some value, and drop the same ticket when the field is empty?

| Field | JQL lines | Read by the app | Drop empty tickets | Do not (why) |
| --- | --- | --- | --- | --- |
| assignee | 16 | 4 | 4 | 0 |
| component | 7 | 3 | 3 | 0 |
| labels | 17 | 10 | 4 | 6 (2 add `OR labels is EMPTY`, 4 pair it with `labels = X`, which already needs a label) |
| fixVersion | 13 | 6 | 1 | 5 (3 add `OR fixVersion is EMPTY`, 2 also need a version) |
| priority | 3 | 0 | 0 | 0 |
| status (control) | 53 | 44 | 0 | 44 (Jira always fills status) |

Not read: 42 lines: 12 are SQL, 2 a web address, and 28 a JQL template the reader cannot parse (an open quote, a `WAS`
history clause, a text search on the field itself). The app says it cannot read those; it does not guess.

**12 of the 23 rules the app could read drop every ticket with that field empty, in 10 projects.** Examples, each
linked to the line: `watcher = currentUser() AND assignee != currentUser()` (three projects: watched work nobody
owns is dropped), `project = SD AND labels != triaged` (untagged tickets never reach triage),
`... AND component != Test` (three filters in one project), `... AND fixVersion NOT in (%s)` (OpenDaylight's
release notes tool). The other 11 do not lose tickets to an empty field: 5 already add `OR ... is EMPTY`
(pioug/atlassian-frontend-mirror, a public copy of Atlassian's front end code) and 6 already need a value on that field. The 44 status rules, the control, all
come out "no loss", as they should.

I checked all 23 verdicts by hand against the line: all 23 are right. This is a small sample of public code, not
of saved filters inside companies; saved filters cannot be read without a sign in.

Raw: `raw/rules-in-the-wild-jql.json` (the 109 JQL lines) and `raw/rules-in-the-wild-checked.json` (each verdict with its GitHub link) are in this judging pack and left out of the public copy, because they hold other people's rule text. `rules-in-the-wild.json` (every search and line) is in the private repository only. Scripts: `tools/rules-in-the-wild.py`,
`tools/rules-in-the-wild-jql.py`, `tools/wild-check.ts`. Tests for the reader:
`packages/engines/between-queues/test/relate.test.ts` ("one rule on its own").

## 5. Rules people posted on the Atlassian Community, run through the app

Public sites hide saved filters, so this reads the next best thing: the rules people posted when they asked
for help, and the fixes others posted as answers. 10 public threads, read 9 Dec 2026 (the same threads as
SOURCES.md). The app's `checkFix` (the same reader that makes the repair) ran each posted rule beside the queue it
should complete, the plain opposite the asker names, and said for every kind of ticket whether it reaches exactly
one queue. Atlassian's Community terms (https://www.atlassian.com/legal/community-platform-terms-of-use, sections 1 and 9) do not let us copy or pass on posts. So no
posted rule or sentence is shown here: each row gives the rule's shape in our own words, with the link to its thread.

**Two queues is the common case.** All 9 threads whose rules the app ran are a two-way split: one value (or one owner), and everything else. None asks about three or more queues. (The 105 pairs in section 1 are two-way by design, so they cannot show this.)

**11 rules from askers: 8 lose or misplace tickets. 13 posted answers: 6 are wrong, 6 are right, 1 the app cannot read (`membersOf()`) and says so.**
The wrong answers are of three kinds the app names: the same `!=` leak again (`NOT IN` one named owner), a
missing bracket that pulls in tickets from every other project (thread 2558877's asker saw this happen), and two
rules joined with AND that find no ticket at all.

| Thread | Who | The rule's shape, in our words | What the app finds |
| --- | --- | --- | --- |
| [1044092](https://community.atlassian.com/forums/Jira-questions/Query-quot-assignee-currentUser-quot-doesn-t-return-the-right/qaq-p/1044092) | asker | owner `!=` me, inside one project | misses: tickets with no owner |
| [1044092](https://community.atlassian.com/forums/Jira-questions/Query-quot-assignee-currentUser-quot-doesn-t-return-the-right/qaq-p/1044092) | answer | owner `!=` me OR owner empty, in brackets, inside one project | correct |
| [965038](https://community.atlassian.com/forums/Jira-questions/Is-it-possible-to-filter-by-Assignee-is-NOT-User/qaq-p/965038) | asker | owner `!=` one named person | misses: tickets with no owner |
| [965038](https://community.atlassian.com/forums/Jira-questions/Is-it-possible-to-filter-by-Assignee-is-NOT-User/qaq-p/965038) | answer | owner `NOT IN` one named person | misses: tickets with no owner |
| [965038](https://community.atlassian.com/forums/Jira-questions/Is-it-possible-to-filter-by-Assignee-is-NOT-User/qaq-p/965038) | answer | owner in a group function AND owner `NOT IN` one person | cannot be read: The function membersOf() on assignee cannot be predicted. |
| [965038](https://community.atlassian.com/forums/Jira-questions/Is-it-possible-to-filter-by-Assignee-is-NOT-User/qaq-p/965038) | answer | owner `!=` me | misses: tickets with no owner |
| [965038](https://community.atlassian.com/forums/Jira-questions/Is-it-possible-to-filter-by-Assignee-is-NOT-User/qaq-p/965038) | answer | owner `!=` me OR owner empty, in brackets | correct |
| [965038](https://community.atlassian.com/forums/Jira-questions/Is-it-possible-to-filter-by-Assignee-is-NOT-User/qaq-p/965038) | answer | the asker's rule AND owner empty, OR the asker's rule AND owner `!=` one person | correct |
| [2276735](https://community.atlassian.com/forums/Jira-questions/JQL-for-component-does-not-equal-quot-quot-but-includes-all/qaq-p/2276735) | answer | component `NOT IN` two values OR component empty | correct |
| [2276735](https://community.atlassian.com/forums/Jira-questions/JQL-for-component-does-not-equal-quot-quot-but-includes-all/qaq-p/2276735) | answer | the same, written without a space before the bracket | correct |
| [2276735](https://community.atlassian.com/forums/Jira-questions/JQL-for-component-does-not-equal-quot-quot-but-includes-all/qaq-p/2276735) | answer | component `!=` one value OR component `!=` the other OR component empty | counts the A and B tickets in both queues |
| [2558877](https://community.atlassian.com/forums/Jira-questions/JQL-show-all-issues-But-not-assigned-Jack-Jill-and-also/qaq-p/2558877) | asker | project and four statuses AND owner `NOT IN` two people OR owner empty, with no brackets | takes unowned tickets from every project, and from SF in any status |
| [2558877](https://community.atlassian.com/forums/Jira-questions/JQL-show-all-issues-But-not-assigned-Jack-Jill-and-also/qaq-p/2558877) | answer | the same with brackets round the two owner parts | correct |
| [1821003](https://community.atlassian.com/forums/Jira-questions/Jira-filter-doesn-t-show-items-with-empty-parameter-if-use/qaq-p/1821003) | asker | labels `!=` one label, inside one project | misses: tickets with no label |
| [1821003](https://community.atlassian.com/forums/Jira-questions/Jira-filter-doesn-t-show-items-with-empty-parameter-if-use/qaq-p/1821003) | asker | labels `!=` one label OR labels empty, in brackets, inside one project | correct |
| [1465320](https://community.atlassian.com/forums/Jira-questions/to-exclude-values-also-excludes-the-empty-value/qaq-p/1465320) | asker | labels `NOT IN` two values | misses: tickets with no label |
| [1465320](https://community.atlassian.com/forums/Jira-questions/to-exclude-values-also-excludes-the-empty-value/qaq-p/1465320) | asker | a field `!=` a value OR the field empty (the field is labels) | correct |
| [1230564](https://community.atlassian.com/forums/discussion/1230564/jira-filtering-out-empty-when-using-not-in) | asker | component `NOT IN` two values | misses: tickets with no component |
| [1230564](https://community.atlassian.com/forums/discussion/1230564/jira-filtering-out-empty-when-using-not-in) | asker | component empty OR component `NOT IN` two values | correct |
| [393249](https://community.atlassian.com/forums/discussion/393249/why-in-jql-not-equal-value-does-not-return-fields-that-are-empty) | asker | fix version `!=` one version, inside one project | misses: tickets with no fix version |
| [393249](https://community.atlassian.com/forums/discussion/393249/why-in-jql-not-equal-value-does-not-return-fields-that-are-empty) | answer | fix version `!=` that version AND fix version empty, both inside the project | finds no ticket at all |
| [1343713](https://community.atlassian.com/t5/Jira-Software-questions/How-do-I-create-JQL-filter-that-excludes-certain-values-in-a/qaq-p/1343713) | asker | labels `NOT IN` two values, after a start that was not posted (project = P stands in) | misses: tickets with no label |
| [1343713](https://community.atlassian.com/t5/Jira-Software-questions/How-do-I-create-JQL-filter-that-excludes-certain-values-in-a/qaq-p/1343713) | answer | the same OR labels empty, with no brackets | takes tickets from outside the project: tickets with no label in every other project |
| [1343713](https://community.atlassian.com/t5/Jira-Software-questions/How-do-I-create-JQL-filter-that-excludes-certain-values-in-a/qaq-p/1343713) | answer | the same OR labels null, with no brackets | takes tickets from outside the project: tickets with no label in every other project |

Raw: `records/community-threads-index.json` (per thread: the link, the title, the day read, our counts and a note in
our words). The rules as run with the app's full answer (`raw/community-checked.json`, `records/community-checked.json`) are in this judging pack and left out of the public copy.
The post text is in no file we ship. The scripts that read and run them (`tools/community-rules.py`, `tools/community-check.ts`) are in the private repository, not in the public copy.
Tests, on rules we wrote with the same shapes: `packages/engines/between-queues/test/community.test.ts` (11).

## 6. The week of Hadoop tickets behind the traps and the sample, read again today

The first screen is XWiki (section 8). One week of real Apache Hadoop tickets sits under "Try an example": the
"Two more traps" panel and "the usual fix" run on it, it is "A week of open tickets" in the "Other public tickets"
list and the tickets under "Try other rules" and "Three queues or more", and "Make a sample and check it live" copies it into
your own empty project. The week is every HADOOP ticket made
6 to 12 May 2019 (ISO week 19) that was still unresolved in The Public Jira Dataset's copy of issues.apache.org
(January 2022). There are 10. The app keeps only each ticket's key, the day it was made, its work type and its
components. The tickets are real. The queue rules run on them are our example: Hadoop's own queues are not public.
In one sentence: the tickets were made 6 to 12 May 2019; a research archive copied them from issues.apache.org in January 2022, while still open; we read them again there on 9 December 2026, and the 4 in neither queue are still open, with no component.

| Ticket | Made | Work type | Components | `component = common` / `component != common` | On issues.apache.org, 9 Dec 2026 |
| --- | --- | --- | --- | --- | --- |
| HADOOP-16295 | 2019-05-06 | Sub-task | none | **neither** | Open, no component |
| HADOOP-16296 | 2019-05-06 | Sub-task | none | **neither** | Open, no component |
| HADOOP-16297 | 2019-05-06 | Sub-task | none | **neither** | Open, no component |
| HADOOP-16298 | 2019-05-06 | Improvement | security | every other | Patch Available, security |
| HADOOP-16300 | 2019-05-07 | Bug | none | **neither** | Open, no component |
| HADOOP-16303 | 2019-05-09 | Bug | common, test | common | Open, common and test |
| HADOOP-16304 | 2019-05-09 | Bug | test, util | every other | Open, test and util |
| HADOOP-16305 | 2019-05-09 | Bug | common | common | Open, common |
| HADOOP-16308 | 2019-05-10 | Sub-task | fs/s3, test | every other | Resolved (Fixed), now a Bug, fs/s3 and test |
| HADOOP-16309 | 2019-05-12 | Bug | build | every other | Open, build |

So the split misses 4 of 10, and no viewer is assumed: a ticket with no component is in neither queue whoever looks.
All 4 were still open on 9 December 2026, seven and a half years later, still with no component. HADOOP-16303 has
two components; it is in the first queue only, because on a field with many values `!=` means "does not contain".

**Where "add OR is EMPTY" goes wrong, on the same tickets.** A rule with two parts: queue one takes common work and
every bug (`component = common OR issuetype = Bug`), queue two the rest (`component != common AND issuetype != Bug`).

| Queue two's rule | Result on the 10 tickets |
| --- | --- |
| As written | 3 missing: HADOOP-16295, HADOOP-16296, HADOOP-16297 |
| The usual fix: `... OR component is EMPTY OR issuetype is EMPTY` | 0 missing, 1 in both queues: HADOOP-16300 (a bug, so queue one; no component, so queue two) |
| The app's repair: `(component != common OR component is EMPTY) AND issuetype != Bug` | 0 missing, 0 in both queues |

On all of Hadoop on 9 December 2026: 3,004 open tickets; 421 open bugs with no component, each of which the usual
fix puts in both queues; 555 open tickets that are not bugs and have no component, each missing as written.

The same split by component on all open Hadoop tickets is section 2's first row: 977 of 3,002 in neither queue. Other reads that day gave a number 1 or 2 lower; why is in one place: PROOF.md, the row on the 977 open Hadoop tickets.

Raw: `hadoop-week-today.json` (the live read: `GET /rest/api/2/search` for the 10 keys, HTTP 200, each ticket's
status, resolution, work type and components; and the three counts above, each with its JQL and HTTP 200). Script
for the week: `packages/engines/between-queues/tools/extract-hadoop.py` (streams the dataset's MongoDB dump, keeps
HADOOP tickets, then picks the week). The week ships in the app: `packages/engines/between-queues/src/fixtures/hadoop-week.json`.
Tests: `packages/engines/between-queues/test/engine.test.ts`, "the sample pair: one component and every other, on a
real week of Apache Hadoop tickets" (4); `apps/between-queues/test/server.test.ts`, "the usual fix trap compares the
usual quick fix with the repair, on the public week of tickets" (3).

## 7. Jira's own search against the app's reader, on the Hadoop week's rules

Every rule the app runs on the Hadoop week was sent to issues.apache.org's own search on the same 10 tickets
(`key in (HADOOP-16295, ...) AND (rule)`, no sign in, read 2026-12-09). The app's reader then ran each rule on the
same tickets' live components and work types. For all 8 rules it picks the same tickets as Jira, including the rule
whose meaning depends on AND being read before OR.

| Rule | HTTP | Jira found | Keys (HADOOP-) | The app's reader |
| --- | --- | --- | --- | --- |
| `component = common` | 200 | 2 | 16303, 16305 | same |
| `component != common` | 200 | 4 | 16298, 16304, 16308, 16309 | same |
| `component != common OR component is EMPTY` | 200 | 8 | 16295, 16296, 16297, 16298, 16300, 16304, 16308, 16309 | same |
| `component = common OR issuetype = Bug` | 200 | 6 | 16300, 16303, 16304, 16305, 16308, 16309 | same |
| `component != common AND issuetype != Bug` | 200 | 1 | 16298 | same |
| `component != common AND issuetype != Bug OR component is EMPTY OR issuetype is EMPTY` | 200 | 5 | 16295, 16296, 16297, 16298, 16300 | same |
| `(component != common OR component is EMPTY) AND issuetype != Bug` | 200 | 4 | 16295, 16296, 16297, 16298 | same |
| `component in (build, "fs/s3", security, test, util)` | 200 | 5 | 16298, 16303, 16304, 16308, 16309 | same |

Raw: `raw/hadoop-week-jira-rules.json`. Script: `packages/engines/between-queues/tools/jira-vs-reader.py`. Test:
"the reader agrees with Jira: the Hadoop week rules, run by Jira itself on the same 10 public tickets" (10 cases, in
`packages/engines/between-queues/test/engine.test.ts`). Every ticket's
components are the same on Jira today as in the archive copy the app holds, so the component rules give the same
tickets on both. One work type changed since the archive: HADOOP-16308 was a Sub-task and is a Bug today, so the rules
that name the work type are compared on today's fields.

## 8. XWiki: a real team's own split, its own miss, and its filters today (the first screen)

XWiki's saved filter 16837, "Issues fixed in XWiki 16.10.0", reads `resolution = Fixed AND component != "Development Issues only" AND project in (XCOMMONS, XRENDERING, XWIKI) AND fixVersion in (16.10.0, 16.10.0-rc-1)`. It sits on the public release dashboard 15815. On 11 Feb 2025 someone told XWiki's forum that it counted 65 tickets and missed 3 with no component ([thread 16442](https://forum.xwiki.org/t/issues-fixed-with-no-component-arent-counted-or-listed-in-release-dashboards/16442)). A maintainer set the 3 components by hand the same day, and on 4 Mar 2025 the team wrote a rule: every ticket gets a component ([thread 16623](https://forum.xwiki.org/t/jira-components-must-be-set/16623)).

`packages/engines/between-queues/tools/extract-xwiki.py` rebuilds the release as it was at 5:00 PM UTC that day from each ticket's change log. 90 tickets: 22 developers only, 65 counted, 3 in neither (XWIKI-22484, XWIKI-22627, XWIKI-22649). 4 more were Confidential at that hour and are left out; with them the count would be 69, not the forum's 65. The same script asks jira.xwiki.org itself to run 10 rules on 166 fixed tickets of releases 17.4.6, 17.7.0 and 17.9.0 (4 with no component); the app's reader picks the same tickets as Jira for all 10. Raw: `raw/xwiki-16.10.0.json`, `raw/xwiki-jira-rules.json`.

`packages/engines/between-queues/tools/xwiki-release-filters.py` reads all 421 public dashboards on 9 Dec 2026. 204 release filters have the same shape. For each, the tickets it counts plus the developers only tickets plus the tickets with no component equal the release. 35 of them drop tickets today, 49 tickets in all. Since the rule of 4 Mar 2025, 2,433 tickets were fixed and 14 of them have no component. Raw: `raw/xwiki-release-filters.json`.

## 9. Moodle: every public filter that excludes a value

`packages/engines/between-queues/tools/moodle-filters.py` reads all 61 public filters on moodle.atlassian.net (Jira Cloud, anonymous) on 9 Dec 2026. 8 exclude a value of a field that can be empty. 4 write the guard by hand (`labels is EMPTY OR labels not in (...)`): 10404, 10403, 10534, 28897. 4 do not: 10039, 10040, 10400, 10043. The two integration filters show both kinds: 10404 "Filter for Integration prioritisation" is guarded, 10400 "Integration backlog" is not. Run today, they drop 0 open tickets, because every ticket in integration carries a label. The risk is real; the loss today is 0. Raw: `raw/moodle-public-filters.json`.
