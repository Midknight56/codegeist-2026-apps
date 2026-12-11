# Where the large work sits in real years

## Which figure covers which people

Four counts appear in these files. They are different groups, not one group counted four times. The "Who" column is read from the filter in each script (`packages/engines/my-year/bench/`); I did not run them again for this table.

| People | Who | Where the figure is used | Status |
| --- | --- | --- | --- |
| 22 | 4 projects (KAFKA, FLINK, HIVE, HBASE), 20 or more finished, 10 or more sized, 8 December | The first section below ("a median 7 of 10 before July", 68%) | REPLACED by the 97 figure. Kept for the record only. Not used in the write-up. |
| 90 | 15 projects, 20 or more finished and 10 or more with a size known from days in progress (`three-real-years.ts`) | "Three years, from 15 projects": the quarter, middle and three quarters of the order | Used for the three pictures |
| 97 | The same 15 projects, 20 or more finished and a ten largest found by the app's own code (`forgotten-wide.ts`) | "6 of 10 before July" (58%) in `REAL-SENTENCES.md` | Current figure for the whole year. No longer in the criteria block |
| 299 | The same 15 projects, 10 or more finished | The checker on real sentences and the planted claims (`REAL-SENTENCES.md`) | Used for the checker |

(A different 22 appears under "A real 30 days": the people who finished 8 or more items in 16 November to 15 December 2025. It is not the 22 above.)

8 December 2026. Read from Apache's public Jira (issues.apache.org), no sign in, by the app's own ledger and sizing code.

### The first figure, for 22 people (REPLACED: see the table above)

| | |
| --- | --- |
| Projects | KAFKA, FLINK, HIVE, HBASE |
| Period | 1 January to 15 December 2025 |
| Fixed items with an assignee read | 3,131 |
| People with 20 or more finished items and 10 or more sized ones | 22 |
| Their ten largest closed before July (median) | 7 of 10 |
| All their ten largest, closed before July | 68% (52% of the period is before July) |
| People with 5 or more of the ten closed before July | 18 of 22 |
| All their ten largest, closed more than six weeks before 15 December | 93% (88% of the period is that old) |

## One year of the 22

REPLACED. The write-up and gallery 08 use the middle year of "Three years, from 15 projects" below.

Picked by a rule, not by hand: the middle year by number of things finished, among those sized by days in progress.

| | |
| --- | --- |
| Things finished in 2025 up to 15 December | 30 |
| Closed in the six weeks before 15 December | 2 |
| Of the ten largest, closed in those six weeks | 1 |
| The ten largest, largest first (month closed, days in progress) | Dec 270, Aug 167, Mar 76, Feb 38, Mar 33, Jan 23, Jan 15, Mar 7, Mar 6, Jan 6 |

No name, title or work item number is given, so the table does not say who it is.

## What this says and what it does not

For these people the large work sits earlier in the year than an even spread would put it. A review written from the last few weeks would start from the wrong end.

It does not show that anyone forgot anything. These are open source contributors, not office staff, and "large" means the app's own measure: days in progress while assigned (days held for 2 people whose items never sat in progress). No name is read out or kept in this repository.

## Run it again

    npx vite-node packages/engines/my-year/bench/public-years.ts -- <a folder to keep the downloaded pages in>

The trackers change, so a later run can differ by a little.

## Three years, from 15 projects (9 December 2026)

Same source and same code, read again for 15 Apache projects (KAFKA, FLINK, HIVE, HBASE, HDFS, HADOOP, SPARK, IGNITE, IMPALA, CASSANDRA,
CAMEL, NIFI, OAK, HDDS, SOLR), 1 January to 15 December 2025. 90 people finished 20 or more items and had 10 or more sized. Picked by a rule, not by hand:
the quarter, the middle and three quarters of the order by number of things finished. No name, title or work item number is kept.
Script: `packages/engines/my-year/bench/three-real-years.ts`. Numbers: `real-years-three.json`. Picture: `docs/submission/my-year/stills/15-three-real-years.png`
(`python tools/chart-three-years-bz.py`).

| Year | Things finished | Closed in the last six weeks | Of the ten largest, in the last six weeks | Of the ten largest, before July |
| --- | --- | --- | --- | --- |
| A quieter year | 28 | 0 | 0 | 8 |
| A middle year | 38 | 4 | 1 | 8 |
| A busier year | 66 | 5 | 2 | 4 |

The years do not look alike. In two the ten largest sit early (8 of 10 before July). In the busier year they are spread (4 before July) and a
draft from the last six weeks still has only 2 of the ten. This does not show that anyone forgot anything.

## A real 30 days (9 December 2026)

Same source and same code. The 30 days are 16 November to 15 December 2025. A draft written from memory is taken as one that has only the last 7 days (9 to 15 December). People: the 22 who finished 8 or more items in the 30 days, 5 or more of them sized. The pick is the middle of the order by number finished. No name, title or work item number is kept.
Script: `packages/engines/my-year/bench/thirty-day-run.ts`. Numbers: `real-thirty-days.json`.

| | The middle person | Median of the 22 |
| --- | --- | --- |
| Items finished in the 30 days | 12 | 11.5 |
| Of them, closed in the last 7 days (what the draft has) | 3 | 2 |
| Of the 5 largest, closed before the last 7 days (what the draft misses) | 3 | 4 |

All 22 of the 22 had at least one of their 5 largest missing from such a draft. My Year lists all of the items, the largest first, and checks each line. The rule that the draft is the last 7 days is ours: it stands for a draft written from what is fresh. This does not show that anyone forgot anything. These are open source contributors, not office staff.
