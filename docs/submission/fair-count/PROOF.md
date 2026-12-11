# Proof for judges, in full

The long form of the "Proof for judges" lines of the write-up, as they were before they were cut to one line each.

### What the starter project shows

5.1 has the most login loop tickets (20 of 212, 9%). 5.2 has 19 of 64 (30%), 4.1 times as often as in the other releases. The table is in TRACKERS.md.

The heat map shows one teal cell, 5.2 login loop: 19 of 64 tickets against 26 of 360 elsewhere. The lead clicks it and reads what to do next. The cell page shows the work item it opens, with its summary and its text, and a note box that refuses "5 times" because the cell says 4.1. A release that is worse at everything shows no cell above its fair share, which is why the ticket totals stand beside each release.

### One real case, read by hand

We read the real bugs behind a cell in Apache's public Jira. In Flink's Runtime / Network component, the share named release 1.16.1: 8 of its 163 bugs. The 8 tickets are FLINK-31244, 31293, 31298, 31346, 31386, 31393, 31763 and 32027. Six of them are one problem: the batch shuffle and the pool of network buffers hanging, deadlocking or timing out at the wrong time. The other two are noisy tests. Six of the eight were fixed in 1.16.2, the next patch: five of the network problems and one of the tests. That is what a lead does with the cell: open the tickets, see one cause, give them to one owner.

The plain count named 1.18.0 (14 bugs) for the same component. Thirteen of those 14 list 1.18.0 itself among the versions that fixed them. They were found while that release was built, so the count's pick was not a missed fire, only a busier release.

### How often the two answers differ, and what that does not say

Where a release had more than its share of a component, the release with the most bugs was another one in 39 of 139 components (28%). Counting each bug once, as the setting "count a ticket that names several releases once" does, gives another figure that TRACKERS.md shows. That is how often the two answers differ. It is not how often the count is wrong. Followed to the next patch of both releases, the share's release had more fixed in 12 of 30 cases, the count's in 13, and 5 tied. The share is a diagnostic, not a prediction. A diagnostic is still worth having: it tells a lead which tickets to read first, and the reading decides.

### The same tickets, three ways

Counts point at 5.1, a percentage pivot at 5.2 on clean data, and Fair Count at 5.2 with 4.1 times and its range 2.4 to 7.0. The table is in TRACKERS.md.

Clean data is the pivot's best case. On the real bugs of 16 Apache projects (6,826 cells), a percentage pivot read for "twice as common here as elsewhere" leaves 1,151 cells to look at, 766 of them with only 1 or 2 bugs. Fair Count marks 217. The count table and the pivot are ours, built from the same tickets (PIVOT-VS-SHARE.txt). We did not run Jira's gadget or eazyBI themselves.

### How the rule works

A cell is above its fair share when it has at least 3 tickets, at least twice the share of the others, and a significance score of at least 4. Cells that may be luck are marked "may be chance". The engine agrees with the scipy library on 44 tables. The Method page in the app holds the working. The real output of the two runs, from TEST-RUN.md:

```text
npx vitest run apps/fair-count packages/engines/fair-count: 316 passed, 0 not passed, in 36 files.
Tables: 44. Largest difference from scipy 1.18.1: ratio 0.0e+0, range low 1.4e-14, range high 3.4e-13, chi squared 1.1e-13.
```

### What is new, and what is not

The statistic is the old part: it is the rule drug safety monitoring uses, where popular drugs collect the most reports of everything. What the app adds:

- Each cell keeps its ratio at every count and draws it as a line with a named rule, "rising". A chart of ticket totals cannot show that, because totals only grow. A real Kafka cell, system tests in 3.8.0, went 3.9, 4.5, 5.0, 5.3, 6.1, 7.4 over six counts.
- A note for a work item is checked by code before it is written. Every number in the note is compared with the cell's own numbers: "5 times" is refused when the cell says 4.1, and so is a number written as a word. Wording that says the opposite of the verdict is caught by a list of phrases, so a person still reads the note.

The Fair Count agent in Rovo has 8 actions and 3 skills. The counting is done by code, and the agent has no tool that computes. Other agents can ask for the cells above their fair share through the Model Context Protocol. "Who owns this" reads linked deployments from the Teamwork Graph as the person looking. The app also puts a panel on a work item and a gadget on a dashboard.

### The closest usual ways

On the pages we read (SOURCES.md), none of these shows one kind of problem as a share of a release compared with its share in the other releases, with a test of whether the gap is chance.

A count chart, Jira's two dimensional gadget and eazyBI each give counts or tables you read yourself. None tests whether a gap is chance. The comparison table is in SOURCES.md.

### Limits, privacy and cost

A ticket that names several releases is counted in each, unless the setting "count a ticket that names several releases once" is on. "Public trackers" is saved counts of real bugs, not a live team, and the starter project is made up. A count more than a day old is made again when someone opens the app. Fair Count finds where to look, not the cause, and it does not read ticket text.

Only the two chosen fields are read. One count is shared by the project, so only a person who may edit there replaces it. No paid service is called.

## Eight real components, read by hand

Where the count and the share name different releases, we read the real bugs behind the share's cell in Apache's public Jira (bugs created 8 December 2022 to 7 December 2026, read 9 December 2026) and asked one question: do at least 3 of them, and more than half, name the same part or the same mechanism? We chose the eight cases ourselves, from those followed to a next patch, to cover three projects. They were not drawn at random, and the judgement is ours.

| Component and release the share named | Bugs in the cell | What they have in common | Shared cause? | Next patch fixed (share side) |
| --- | --- | --- | --- | --- |
| Flink, Runtime / Network, 1.16.1 | 8 | 6 are the batch shuffle and the network buffer pool hanging, deadlocking or timing out | Yes, 6 of 8 | 6 of 8 |
| Flink, API / Python, 2.0.1 | 7 | 5 are Python functions getting wrong dates, timestamps or row kinds | Yes, 5 of 7 | 2 of 7 |
| Spark, Build, 3.5.3 | 5 | 3 are "Spark 3.5.3 does not compile" or a build failure | Yes, 3 of 5 | 3 of 5 |
| Flink, Deployment / Kubernetes, 1.16.2 | 4 | 3 are tests of the Kubernetes feature (a deadlock, an image pull, a test fixture) | Yes, 3 of 4, but tests, not the product | 1 of 4 |
| Kafka, connect, 3.4.0 | 18 | 7 are source connector tasks, 4 are plugin loading, the rest are single bugs | Partly: 7 of 18 is under half | 7 of 18 |
| Kafka, kraft, 3.4.0 | 10 | 4 are the move from ZooKeeper to KRaft | Partly: 4 of 10 | 2 of 10 |
| Flink, Runtime / REST, 1.20.5 | 5 | a test, an SSL setting, a thread dump, a dashboard label and a back pressure error | No | 3 of 5 |
| Spark, Kubernetes, 3.2.0 | 7 | seven different problems | No | 0 of 7 |

Four of the eight held one cause, two partly, two not. So the share is a good pointer about half the time here, and a lead finds out by reading a few tickets, which is the use we claim. The next patch fixed a larger part on the share's side in some cases and a smaller one in others (see the 12 against 13 of 30 in TRACKERS.md).

