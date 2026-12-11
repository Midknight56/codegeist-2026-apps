A ticket chart blames the biggest release for every kind of bug, because the biggest release has the most tickets of every kind. Fair Count compares each release's share instead, the part of its own tickets that are of one kind, and shows which cell stands out. It runs inside Jira on Atlassian Forge with a Rovo agent, for the support or triage lead who decides where to look first. Why it matters: a lead who looks at the wrong release spends the week on the wrong tickets; in Flink the count pointed at one release and the share at another, where six of eight tickets were one problem.

Try it: install, press "Create a starter project and load it" (inside a project the same button reads "Load the starter data"), open "Heat map" and click the teal cell, then press "Open a work item for the owning team". A short path and a full walk are in the [JUDGES.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/fair-count/JUDGES.md) file of the code repository.

**What the site needs:** Jira Cloud, and an organization admin to install (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"). The agent and outside tools need Rovo on (Atlassian: "you must have Rovo activated"), and an admin turns outside tools on under Connected apps. No screen calls Rovo.

The third picture of the gallery shows the heat map with its one teal cell, 5.2 login loop (19 of 64 tickets, 4.1 times its share), and the page it opens, next to each other.

## Judging criteria at a glance

**Technological Implementation.** A published rule for "above its fair share", checked against a statistics library on 44 tables and run on 43,069 real bugs. 316 tests.

**Design.** The first screen says the answer in one sentence before anything is loaded. Then one heat map with a legend, and a cell page that shows what to do next and opens one work item with one button.

**Potential Impact.** In plain words: in Flink, the count said "look at release 1.18.0", and the share said "look at 1.16.1". Opening the 8 tickets behind the share showed six of them were one problem, in how the batch shuffle uses network buffers, and six of the eight were fixed together in the next patch. The share does not predict later fixes better than the count (with releases of 20 bugs or more: 12 of 30 cases against 13, 5 tied), so a lead treats it as a place to look and decides after reading the tickets.

**Innovation/Idea.** The method is the proportional reporting ratio from drug safety signal detection (Evans, Waller and Davis, 2001): how much more often a side effect is reported for one drug than for all the others, which finds the signal a total hides. For a software team it changes "which release has the most bugs" into "which kind of bug is crowded in which release". Two parts are new here, and no chart or pivot has them: each cell's ratio drawn over time with a named "rising" rule, and a note that code refuses unless every number in it is the cell's own.

**Presentation.** The answer comes first in one sentence, the try path in [JUDGES.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/fair-count/JUDGES.md) lists each press with the result to expect, and the proof lines follow in the order of these lines.

## How a lead uses it

1. The lead picks the two fields to count, such as fix version and a kind label (components or priority work too). Tickets with no value in either are left out, and the screen counts them.
2. "Two bars" shows the plain count and the share side by side, and one sentence says which release each one blames.
3. "Heat map" shows every release against every kind. Teal is above its fair share, hatched is too few tickets to tell, and "may be chance" marks the cells that do not stand when all of them are allowed for.
4. A click opens the cell page: the four counts, what to do next, the tickets behind the number, and the work item it opens for the owning team. Under "Check a note" the agent's note is refused unless its numbers are the cell's.
5. "New since last time" lists the cells that became above their fair share, and each cell draws its ratio over the counts that were kept, with the rule "rising" named.

## Who uses it, and when

A support or triage lead opens Fair Count on Monday, before choosing which release to look at first. They read the one sentence on the first screen, click the teal cell and open the tickets behind it. If those tickets share a cause, they open one work item for the team that owns them, and the note on it is checked by code before it is written. If the tickets do not share a cause, the lead has lost a few minutes and goes back to the count. Each week the list "New since last time" shows the cells that became above their fair share.

## One real case, screen by screen

The app holds saved counts of real bugs from five Apache projects. Three of them, Kafka, Spark and Flink, are on the Public trackers tab, so a judge can walk a real case with nothing of their own loaded.

1. Open "Public trackers" and keep KAFKA. A line says that in 5 of its components the count names another release than the share.
2. Keep the component "connect". The headline reads: "The count blames 3.6.0: 20 of the 153 connect tickets are in it. The share blames 3.4.0: 18 of its 63 tickets, 2.8 times its share." ([stills/13](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/fair-count/stills/13-a-public-tracker-count-against-share.png)).
3. Look at the two bar charts. By count, 3.4.0 is second. By share it is first: 18 of its 63 tickets are connect tickets, 29%, the top share. 3.6.0 has more of them, 20, but out of 95 tickets, 21%.
4. Click a bar to open its cell page, with the four counts, the ratio over time and a link to the bugs on Apache's own tracker.
5. Read the 18 bugs, which is what a lead would do. We did: 7 are about source connector tasks, 4 about loading plugins, and the rest are single bugs ([PROOF.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/fair-count/PROOF.md), "Eight real components").

The honest answer for this case is "partly". 7 of 18 is under half, so it is not one cause. In the next patch, 7 of the 18 bugs on the share side were fixed, and 2 of the 20 on the count side ([TRACKERS.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/fair-count/TRACKERS.md)).

## How a cell is judged

Four counts make a cell: the tickets of this kind in this release, the same kind in the other releases, and the other kinds in each. The ratio is the share here divided by the share elsewhere. A cell is above its fair share only when all three hold:

* at least 3 tickets in the cell. A setting can raise this floor and can never lower it
* a ratio of 2 or more
* a chi squared value of 4 or more (with the Yates correction), so a small count cannot pass on luck (a kind seen in one release only has no ratio, and must still pass this test)

With the starter project's login loop cell the counts are 19, 26, 45 and 334. The ratio is 4.1, its 95% range is 2.4 to 7.0, and chi squared is 26.6. The same four counts give the same numbers in the scipy library ([TEST-RUN.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/fair-count/TEST-RUN.md)).

Many cells are tested at once, and some would pass by chance. So the app also asks whether a cell still stands when every cell tested with it is allowed for, with the method of Benjamini and Hochberg (1995), and marks the ones that do not as "may be chance". A cell is "rising" only when its ratio went up at each of the last two counts and it is above its fair share now. A step under 0.1 is not counted as a move (packages/engines/fair-count/src).

## What it refuses to do, and why

A wrong number on a work item is worse than no number, because a team acts on it.

* **A number that is not the cell's.** The note is turned down and the answer lists the cell's own numbers: so many of so many here, so many elsewhere, and the ratio.
* **A number written as a word.** "Twice" or "three times" is turned down, because only digits can be checked.
* **A note that argues with the verdict.** A note that says a release is "just bigger" on a cell that is above its fair share is turned down, and so is "worse" on a cell that is not. This is a list of phrases, so a person still reads the note.
* **A ratio on too little.** Under 3 tickets the cell says "too few" and shows no ratio.
* **A write the person could not make.** Nothing is written for someone who cannot edit work items there, or on a work item of another project.
* **A cause.** The app never says why a kind is crowded in a release. It does not read ticket text.
* **Arithmetic by the assistant.** The Rovo agent has no tool that computes. Every number it gives comes from the count the code made.

Epics, sub tasks and the work items the app itself opened are never counted, so its own signals cannot feed the next count.

## What the numbers could not show

We wanted to know whether the share picks the release that a team then fixes. It does not. Across the three ways of counting in [TRACKERS.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/fair-count/TRACKERS.md), a sign test gives 0.81, 1.00 and 1.00 for the chance that a split this uneven came from luck. Inside the release that the share named, the crowded component was fixed in its next patch at about the same rate as everything else: 30 of 165 bugs, which is 18%, against 17% of the other bugs.

So we do not claim a forecast. We claim a shorter search: the share names a small set of tickets, and a person reads them.

## Proof for judges

The long form is in [PROOF.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/fair-count/PROOF.md) and [TRACKERS.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/fair-count/TRACKERS.md) in the code repository.

- **Real components, read by hand.** In Flink's Runtime / Network component the count said "look at release 1.18.0" and the share said "look at 1.16.1"; six of the share's 8 tickets were one problem in the batch shuffle, and six of the 8 were fixed together in the next patch (the 1.18.0 count was a busier release: 13 of its 14 bugs were fixed in 1.18.0 itself). We read eight such cases in three Apache projects, chosen by us and not drawn at random. Four held one cause, two partly, two not (the table is in [PROOF.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/fair-count/PROOF.md)). So the share points well about half the time, and reading a few tickets tells the lead which.
- **What a lead gains, and what not.** The share tells a lead which tickets to read first, and reading them found the one cause. It is not a forecast: across 43,069 real bugs of 56 Apache projects the two answers name different releases in 28% of components (39 of 139), and following the share to the next patch, with releases of 20 bugs or more, fixed more in 12 of 30 cases, the count in 13, 5 tied. So the lead reads the tickets and decides, and the share saves the search.
- **The same tickets, three ways.** On the 424 starter tickets, counts point at 5.1 (20 against 19), a percentage pivot at 5.2 on clean data, and Fair Count at 5.2 login loop with 19 of 64 tickets, 4.1 times as common, the only cell above its fair share. A release that is worse at everything shows no cell above its fair share, which is why the ticket totals stand beside each release. On the real bugs of 16 Apache projects a pivot leaves 1,151 cells to look at and Fair Count marks 217. We did not run Jira's gadget or eazyBI.
- **Limits.** The rule agrees with scipy: over 44 tables the largest difference is 3.4e-13, and 316 tests pass in 36 files, mostly mocks ([TEST-RUN.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/fair-count/TEST-RUN.md) says which runs were real). The agent has 8 actions and 3 skills, and the counting is done by code. "Public trackers" is saved counts of real bugs, not a live team, and the starter project is made up. Fair Count finds where to look, not the cause, and it does not read ticket text. No paid service is called.

## What it costs to run

The app is free, so the sum has to close. Atlassian gives each Forge app 200,000 GB seconds of server time a month, all sites together, and charges $0.000025 for each one after that (Forge pricing page, as written in [apps/fair-count/server/cap.ts](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/fair-count/server/cap.ts)).

| What | The sum |
| --- | --- |
| One site's monthly cap | 500 GB seconds |
| Sites that can use their whole cap at no cost to us | 200,000 / 500 = 400 |
| Cost of each full site after that | 500 x $0.000025 = $0.0125 a month |

A count is shared by everyone in the project. It is made again when someone presses "Count again", or opens the app when the count is more than a day old. Past the cap the screen opens on the last count, and nothing is read from Jira or written there until next month.

## Built with

Atlassian Forge, Jira Cloud, Forge Custom UI, Forge resolvers, Forge key value storage, Rovo agent, Rovo actions, Rovo skills, Model Context Protocol, Teamwork Graph API, TypeScript, React, Vite, Vitest, Node.js, esbuild, Playwright, SciPy for the reference check.

## Category and bonus prizes

Apps for Software Teams. Bonus prize: Best Agents.

It also uses a rovo:mcp module for outside tools, and the Teamwork Graph to read the deployments linked to the tickets behind a cell.
