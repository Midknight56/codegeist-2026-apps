# Between Queues

Finds the tickets that no team queue takes, and tests a repaired queue rule on the same tickets before it is saved.

## Judging criteria at a glance

**Technological Implementation.** Every count on your site comes from Jira's own search, run as you. Our own reader of JQL (Jira's search language) builds the repaired rule and the prediction, and says "could not read this rule" rather than guess. It gives the same keys as Jira's own search for 10 of 10 rules. Check it: the first table in Help, in the app and in help.md.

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

**Real, and what we built.** Real teams' own saved filters: XWiki's release filter 16837 with its 75 day miss, and XWiki's 204 public release filters, 35 of which drop 49 tickets today. The Red Hat filter is real, but the opposite rule beside it is one we wrote. The Hadoop split behind 977, and the 105 test pairs on 22 public projects, are ours, built to measure how often the trap bites, not leaks a team reported. The live pictures come from our own development site. Each claim has its raw file in PROOF.md.

Six live pictures, one job each. Gallery 15: Jira's own NOT search misses today's gap. Gallery 15b: a search for the empty field finds it, if you know the field. Gallery 16c: no search can find a ticket not made yet. Gallery 16d: the prediction comes true. Gallery 16: the prediction on the page. Gallery 16b: the repair for new tickets.

![Live on our development site, the same pair of saved filters: Jira's own NOT search shows no work items; Between Queues says 4 missing and names BQL-5, BQL-3, BQL-2 and BQL-1](../../docs/submission/between-queues/gallery/15-live-jira-not-search-vs-app.png)

![Live on our development site, the same project: a search for the empty field, labels is EMPTY, finds the same 4 tickets today. Between Queues also writes the repaired rule and tests it on the same 10 tickets, 4 missing become 0](../../docs/submission/between-queues/gallery/15b-live-empty-field-search-vs-repair.png)

![Live on our development site, the pair of gallery 16: Jira's own search for tickets in neither queue says there are no work items here yet, so today there is nothing for any search to find. Between Queues on the same pair still says a ticket not made yet, with a label not named in either rule, falls between them](../../docs/submission/between-queues/gallery/16c-live-nothing-to-search-yet-a-gap.png)

![Live on our development site, the same pair made again: at 2:54 PM 11 tickets, 0 missing, and the app names a ticket with a label not named in either rule; BQL-12 is made with the label perf and Jira's own search for neither rule finds it; at 2:57 PM 12 tickets, 1 missing, BQL-12](../../docs/submission/between-queues/gallery/16d-live-prediction-comes-true.png)

![Live on our development site: "11 tickets. 0 missing. 0 in both queues." on two label filters. The app still names the kind of ticket not made yet that falls between, a ticket in project BQL with a label not named in either rule, and offers "Preview the repair for new tickets"](../../docs/submission/between-queues/gallery/16-live-zero-today-prediction.png)

![Live: "Preview the repair for new tickets" on that pair. The first queue is kept, so the rule for "BQL triage" becomes every ticket without a code label, empty labels included. Both queue totals stay the same. The table shows each kind of ticket not made yet in one queue only](../../docs/submission/between-queues/gallery/16b-live-prediction-repair-table.png)

**What the site needs:** a Jira Cloud site admin to install. The agent and outside tools need Rovo on (Atlassian: "you must have Rovo activated"), and an admin turns outside tools on under Connected apps. No screen or saved check calls Rovo.

![Stand-in page: a pair with 0 missing today. The app still names the ticket not made yet that falls between: one with no owner](../../docs/submission/between-queues/gallery/00-zero-today-still-leaks.png)

**What a count cannot say.** You can count today's missing tickets by hand: the scope minus both lists. Above, that count is 0, yet a ticket with no owner, made tomorrow, will match neither queue. Between Queues says so and offers the repair (gallery 00 and 00b). A count also cannot tell you that the usual fix, "add OR is EMPTY", puts a bug in both queues (gallery 07), or that a queue edit just broke the split (gallery 02, live on our development site).

When the app cannot read a rule (for example a text search), it says "could not read this rule" and counts nothing rather than guess.

## Try it without building

Install the published app from the link in [docs/submission/INSTALL-LINKS.md](../../docs/submission/INSTALL-LINKS.md), then follow [JUDGES.md](JUDGES.md).

## Build and test

From the root of the repository, with Node 24 or later:

```bash
npm install
npm run build -w @cg/app-between-queues
npx vitest run apps/between-queues packages/engines/between-queues
```

## Deploy your own copy

You need the Forge CLI (`npm install -g @forge/cli`, version 16.1 or later) and a Jira site where you are an admin.

```bash
cd apps/between-queues
forge login
forge register
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product jira
```

`forge register` gives the copy an app id of your own, so it does not clash with the published app.

## What is where

* `server/`: the server functions (Forge resolvers, Rovo actions, web triggers).
* `src/`: the server functions (Forge resolvers, Rovo actions, web triggers).
* `static/page/src/`: the screens (React).
* `skills/`: what the Rovo agent is told for each of its skills.
* `../../packages/engines/between-queues/`: the rules, with no screen and no network, and their tests.
* `test/`: the app's own tests. `manifest.yml`: the Forge manifest (modules, scopes).
* `JUDGES.md`: a short path to try it, and a full walk.
