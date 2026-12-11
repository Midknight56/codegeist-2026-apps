For the triage lead who splits one Jira project into team queues. A ticket with an empty field can match neither queue, so nobody sees it: XWiki shipped release 16.10.0 with 3 fixed bugs, one of them a Blocker, missing from its release lists for 75 days. Between Queues names those tickets, says where tickets not made yet will land, and tests the fix on the same tickets before anything changes.

A queue is a list a team works from, such as a saved filter. Its rule is the search behind it.

In the gallery, picture 1: Stand-in page: from open to Passed with no help, numbered as the app's step bar, 1 to 4: 1 See the gap, 90 tickets with 3 missing named by key; 2 Preview the repair shows 3 missing become 0, tested on the same tickets; 3 Save as a check gives an amber card, Saved. Not fixed yet; 4 Use this repair turns the card green, Passed

**Try it in 60 seconds.** As a Jira site admin, open the [install link for Between Queues][install], choose your site, then Jira, and accept. Open Between Queues from the Apps menu. A site whose saved filters leak opens on its own worst pair. A new site opens on XWiki's 90 tickets with 3 missing. Then the four steps on the screen:

1. **See the gap.** The 3 tickets in neither queue are named by key.
2. **Preview the repair.** Press it. It shows 0 missing, tested on those tickets.
3. **Save as a check.** Press it. The check runs at once, and its card says "Saved. Not fixed yet" in amber and names the 3 tickets. On the stored XWiki example, the check is kept in the app only.
4. **Use this repair.** Press it. On your own saved filter the button also names the filter and opens a confirm box before it writes to Jira (gallery picture 14), with Undo after. The check passes. On a service desk, Jira lets apps read queues but not change them, so step 4 there is Copy the rule: you paste the new queue's rule into Jira yourself (gallery picture 8). On the stored XWiki example, it changes the example's rule, not your Jira: the screen says "Nothing in Jira changed." (still 04). To check your own filters, press "Run on my site" in the More row.

## Judging criteria at a glance

**Technological Implementation.** Every count on your site comes from Jira's own search, run as you. Our own reader of JQL (Jira's search language) builds the repaired rule and the prediction, and says "could not read this rule" rather than guess. It gives the same keys as Jira's own search for 10 of 10 rules. Check it: the first table in Help, in the app and in [help.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/between-queues/help.md).

**Design.** One path in four steps: See the gap, Preview the repair, Save as a check, Use this repair. A screen has at most one filled button, the press that comes next. Amber means saved, not fixed yet; green means passed; red means a run failed. Check it: the four steps above, and the picture above them.

**Potential Impact.** A real team's own saved filter, XWiki's release filter 16837, left 3 fixed bugs, one of them a Blocker, off its release lists for 75 days. On open Hadoop tickets split by a rule we wrote, the app finds 977 on neither list, where Jira's own `NOT` search says 0 and a `component is EMPTY` search, if you know to write it, gives 975 (read hours apart, as tickets closed). No outside team runs the app yet. Check it: every number has its raw record in the proof pack.

**Innovation/Idea.** Queue coverage testing: test the queues' rules, not the tickets. No tool we found does this: because it reads the rules, Between Queues says where tickets not made yet will land, even at 0 today, and tests a repair on the same tickets before anything changes. Second, it finds tickets in no queue on any field; others do part of that: Queue Coverage for JSM compares requests (its listing says it compares up to 200 visible requests using your current Jira permissions), and `labels is EMPTY` checks one field. On Apache Hadoop, 1,234 open tickets have a component but no owner, which a component check misses. Check it: the table below.

**Presentation.** The first paragraph says who it is for, what went wrong, and what is new. The four steps above are the same in the app, the judge's guide and Help. Every picture says whether it is live or from the stand-in page. Check it: the judge's guide.

| | Reads the queues' rules, not the tickets | Says where tickets not made yet land | Writes a fixed rule and tests it on the same tickets | Finds tickets in no queue | Runs again when a queue changes |
| --- | --- | --- | --- | --- | --- |
| Between Queues | Yes | Yes, even when today's count is 0 | Yes | Yes, on any field the rules name | Yes, at once on a saved filter edit; a service desk queue edit is caught later, once a day (first line under Honest limits) |
| Queue Coverage for JSM | No: it compares requests, up to 200 visible ones, as its listing says | No | No | Yes, service desk requests, run by hand | No |
| DriftGuard | Not on its card | No | No | No | Shows that a filter changed |
| JQL Contract Tests for Jira | No: it checks one saved filter against up to 50 keys you name, as its listing says | No | No: you write the candidate query, and it checks it against the keys you name | No: it checks only the keys you name | No: its listing says it has no scheduled monitoring, alerts, Jira writes or AI |
| Jira's own `NOT` search | No | No | No | Misses the empty field tickets: 0 where the app names 4 on a project, 14 where it names 16 on a service desk (live pictures below) | Only on a timer, with Automation |
| A search for the empty field, such as `labels is EMPTY` | No | No | No | Yes, the same 4 on that project, when you know which field to search and write it by hand: one search for each field (live picture below) | Only on a timer, with Automation |

**Real, and what we built.** Real teams' own saved filters: XWiki's release filter 16837 with its 75 day miss, and XWiki's 204 public release filters, 35 of which drop 49 tickets today. The Red Hat filter is real, but the opposite rule beside it is one we wrote. The Hadoop split behind 977, and the 105 test pairs on 22 public projects, are ours, built to measure how often the trap bites, not leaks a team reported. The live pictures come from our own development site. Each claim has its raw file in [PROOF.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/between-queues/PROOF.md).

Five live pictures, one job each. Gallery picture 2: Jira's own NOT search misses today's gap. Gallery picture 3: a search for the empty field finds it, if you know the field. Gallery picture 4: no search can find a ticket not made yet. Gallery picture 5: the prediction comes true. Gallery picture 6: the repair for new tickets.

In the gallery, picture 2: Live on our development site, the same pair of saved filters: Jira's own NOT search shows no work items; Between Queues says 4 missing and names BQL-5, BQL-3, BQL-2 and BQL-1

In the gallery, picture 3: Live on our development site, the same project: a search for the empty field, labels is EMPTY, finds the same 4 tickets today. Between Queues also writes the repaired rule and tests it on the same 10 tickets, 4 missing become 0

In the gallery, picture 4: Live on our development site, a pair of saved filters that loses nothing today: Jira's own search for tickets in neither queue says there are no work items here yet, so today there is nothing for any search to find. Between Queues on the same pair still says a ticket not made yet, with a label not named in either rule, falls between them

In the gallery, picture 5: Live on our development site, the same pair made again: at 2:54 PM 11 tickets, 0 missing, and the app names a ticket with a label not named in either rule; BQL-12 is made with the label perf and Jira's own search for neither rule finds it; at 2:57 PM 12 tickets, 1 missing, BQL-12

In the gallery, picture 6: Live: "Preview the repair for new tickets" on that pair. The first queue is kept, so the rule for "BQL triage" becomes every ticket without a code label, empty labels included. Both queue totals stay the same. The table shows each kind of ticket not made yet in one queue only

**What the site needs:** a Jira Cloud site admin to install. The agent and outside tools need Rovo on (Atlassian: "you must have Rovo activated"), and an admin turns outside tools on under Connected apps. No screen or saved check calls Rovo.

In the gallery, picture 13: Stand-in page: a pair with 0 missing today. The app still names the ticket not made yet that falls between: one with no owner

**What a count cannot say.** You can count today's missing tickets by hand: the scope minus both lists. Above, that count is 0, yet a ticket with no owner, made tomorrow, will match neither queue. Between Queues says so and offers the repair (gallery picture 13). A count also cannot tell you that the usual fix, "add OR is EMPTY", puts a bug in both queues (gallery picture 12), or that a queue edit just broke the split (gallery picture 7, live on our development site).

When the app cannot read a rule (for example a text search), it says "could not read this rule" and counts nothing rather than guess.

## Who it is for, and how it works

The triage lead splits one project into team queues. A queue is a list a team works from, such as a saved filter, and its rule is the search behind it, written in JQL (Jira's search language). One queue takes one value, for example `component = X`, and another takes everything else, `component != X`. Jira's `!=` never matches an empty field, as Atlassian's public issue JRACLOUD-23030 has said since 2010, so a ticket with that field empty is on no list and nobody sees it.

Open it. If you can read saved filters, it scans them and opens on your own pair that loses the most tickets. On a site with none, it opens on a stored snapshot of XWiki's release filter on its 90 tickets, with "Run on my site" in the More row. Then the four steps of the bar:

1. See the gap: every ticket in neither queue, or in both, by key.
2. Preview the repair, tested on the same tickets first.
3. Save as a check. It remembers each ticket that went wrong and the queue it belongs in. When it runs is the first line under Honest limits. A card shows the words of a rule only to a person Jira still lets read that filter or service desk.
4. Use this repair. Step 4 does one of three things. On the stored example, it changes only the example. On your own saved filter, it writes after a confirm box, with Undo (gallery picture 14). On a service desk, Jira lets apps read queues but not change them, so step 4 there is Copy the rule: it copies the rule for you to add (gallery picture 8).

In the gallery, picture 8: Live on our development site: a service desk with 16 of 21 open requests in no team queue. The repair is one new queue, tested with Jira's own search on the same requests. Step 4 on a service desk: Copy the rule pressed, and the app says "Copied. In Jira, add it as a new queue under the service desk's Queues." Below it, the kinds of request not made yet

On this test desk, 4 of the 5 team queues match no open request, and Jira's own search misses the 2 with an empty Region (gallery picture 11).

In the gallery, picture 9: Live: the new queue added in Jira, and the saved check passes

In the gallery, picture 10: Live: someone takes one empty guard out of the new queue, and the check names the 2 requests that fall out and the struck words

In the gallery, picture 7: Live on our development site: a saved filter edit caught the moment it is saved. It names the 4 tickets now in the wrong place and the kind of ticket not made yet that the edit drops, a ticket in project BQL with no label

In the gallery, picture 15: Stand-in page: Red Hat's filter and a rule we wrote. Red Hat's public filter "7.14.0 Fixed Issues" beside the opposite rule we wrote. 34 items on neither list, and the repair tested with Red Hat's own search

The Facilities desk, read live on our development site: 21 open requests, 16 in no team queue, each by key. Four of its five team queues match no open request: AMER, EMEA and APAC select by an Assets Region, and "Questions for facilities" by a work type, that no open request has. Jira's own count is 0 for each. Gallery pictures 8, 9 and 10 are live on the same desk: the repair, then the new queue added in Jira and passing, then one empty guard taken out and failing.

In the gallery, picture 11: Live on our development site, the Facilities desk: Jira's own NOT search for requests no team queue takes gives 14 and leaves out FAC-183 and FAC-247; Between Queues names all 16 and tests a one queue repair with Jira's own search, and lists the kinds of request not made yet

Why 14 and 16: on this test desk, 4 of the 5 team queues match no open request, and Jira's own search misses the 2 with an empty Region: `region is EMPTY` returns exactly FAC-247 and FAC-183, and `NOT` never matches an empty field. The other 14 fall out because the 3 region queues hold 0 open requests.

## When there is nothing, no access, or Jira fails

A partial read never shows a count. It says in plain words which list it could not read, and gives one next step: "Try again", or "Pick two other queues" when a saved filter is gone.

## How it differs

A test you can repeat on your own site: take two saved filters that split one project and lose nothing today, 0 missing. Jira's own search for tickets in neither queue shows nothing. Between Queues still names the kind of ticket that will fall between them (gallery picture 4, live). Make one ticket of that kind and check again: the app names it by key. We did that on our development site: 0 missing at 2:54 PM, then BQL-12 made with the label perf, then 1 missing, BQL-12, and Jira's own search for neither rule finds the same ticket (gallery picture 5, live).

We searched the Marketplace by hand three times on 10 December 2026, so it is not a full survey. The first search read page 1 of the results for 6 sets of words ([`records/marketplace-hand-search-2026-12-10.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/between-queues/records/marketplace-hand-search-2026-12-10.md)). The second search read pages 1 to 3 for 8 other sets of words ([`records/marketplace-hand-search-3-pages-2026-12-10.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/between-queues/records/marketplace-hand-search-3-pages-2026-12-10.md)). The third read pages 1 to 3 for 8 more sets of words aimed at the prediction and the tested repair ([`records/marketplace-hand-search-prediction-words-2026-12-10.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/between-queues/records/marketplace-hand-search-prediction-words-2026-12-10.md)). We read the first 3 pages for 16 search words (864 cards) and 4 full listings. None says it reads two queue rules together, names a kind of ticket not made yet, or tests a repaired rule on the same tickets. The closest, JQL Contract Tests for Jira, tests one filter against tickets you name. This is not proof that no such app exists. Two more apps work on saved filters: Filter History for Jira (srcplugins, version history for saved filters) and Filter Hygiene (ArdSaor, filter clean up with a check before a change). The search's limit, the full table of 10 other tools and ways, the real teams table, the sampling note, the permissions table and which pictures are live are in [PROOF.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/between-queues/PROOF.md).

## Agents and outside tools

The Between Queues agent in Rovo, and the same three tools over the Model Context Protocol (a standard way for other AI tools to call an app), check two queue rules, list my saved checks and run a saved check. Each calls the same code as the page, as the person asking, and none can change a filter.

## Honest limits

- A saved check runs when you save it, and again the moment one of its saved filters is edited. Anything else, such as a service desk queue edit, waits for the daily run.
- The daily run takes saved checks and saved service desks in turn, about 7 a run. On a site with 200 saved checks, each one has its turn about once in 29 days.
- One daily run starts no new check after 20 seconds and goes on the next day. Our first daily run checked 3 in 8.1 seconds. A test with 200 saved checks proves the order and the wait.
- Fair use: each site has a monthly limit on the app's computing time; [PROOF.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/between-queues/PROOF.md) gives the number. Past it, every count, the daily run and the filter edit run stop until next month.
- Past fair use the page still opens, and Undo, deleting what you saved and removing the sample still work. The full list is in [PROOF.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/between-queues/PROOF.md).
- No outside team runs it yet. The size of the problem comes from public trackers ([PROOF.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/between-queues/PROOF.md)).
- The repair cannot help when the field is not on the ticket's work type: on Jira Software Cloud's public tickets, `priority = High` and `priority != High` still leave 161 missing after the repair, and the preview says so ([REAL-DATA.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/between-queues/REAL-DATA.md), section 3).
- It writes in two places only: into a saved filter you own, after you confirm, and the sample, into an empty project you make. A service desk gets the new queue's rule to copy, since the app cannot make a queue.
- One run reads up to 5,000 tickets a check and 12 team queues a service desk. For a text search the app says it could not read the rule. More limits, with their detail, are in [PROOF.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/between-queues/PROOF.md).

## Built with

Atlassian Forge, Jira Cloud, Jira Service Management, Forge Custom UI, Forge resolvers, Forge scheduled trigger, Forge product events, Forge key value storage, Rovo agent, Rovo actions, Rovo skills, Model Context Protocol, TypeScript, React, Vite, Vitest, Node.js, esbuild, Playwright.

## Data

XWiki's public Jira, jira.xwiki.org, and its forum, read on 9 December 2026 through their public pages and search. The public week of Apache Hadoop tickets, under "Try an example": The Public Jira Dataset by Lloyd Montgomery, Clara Lüders and Walid Maalej (Zenodo, doi:10.5281/zenodo.15719919). Public sprint records: the same dataset as adapted by MA-PMO in Jira Sprint Delivery (Hugging Face, revision 8f00be0). Both CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. Full sources in [SOURCES.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/between-queues/SOURCES.md).

## Category and bonus prizes

Apps for Software Teams. Bonus prizes: agents, Model Context Protocol.

[install]: https://developer.atlassian.com/console/install/c9c8abb4-ce1e-46b3-959f-2516c77e97ff?signature=AYABeOIgmhTKez0xPUOPjecixa4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBzyRZMDXjBWtrjavEJd8w%2FAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBBBaIpm9r4I0aTEBQIBEIA7R5I2OKCzS6Z4YGhsjwRPgBNvLSmHidW0DMfYQFNbwqQmtYtfgC6bjBOAGL4ctzC5NU9X2ax%2FmX5zhMoAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH27JBoi863WBGDrL1467fWAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMxnMiFDcqY%2BAxEolfAgEQgDvlC%2BNCbhu%2BZF86X8D9H2LwTSC9CnLtReQ6nEle8RYEchND6Th6%2BgFcPLpAIaMu7I0nmEvIuBLVfff8tAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAel0eMV7tViWnULfMVwjsvkAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyeR65Dgn3g%2FA%2FbzO0CARCAO%2Bx8Zpfaw4NAMav7vCPRUPzubx%2B64b%2F3wF8qhzD4fVfSfJN3CDPLz%2BVDoH6ZWs%2FvcGhovhwT0gqfFLnAAgAAAAAMAAAQAAAAAAAAAAAAAAAAAPMkefx3K8deRkp4HOO2Ruv%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJje5S7JdRGydSaqr%2FJ0eMiDGx8Zq43yh%2Fooly%2FY6KpVYDnBKpJX3diCIH2BGKmrH45Oit5DGM52kPgBnkwZ79J8CI%3D&product=jira
