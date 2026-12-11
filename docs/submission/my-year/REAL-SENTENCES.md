# My Year's checker on real sentences, and on 299 real years

Read on 8 and 9 December 2026 from Apache's public Jira (issues.apache.org), no sign in. Nothing here names a person or a work item.

**Names on screen.** This file uses the words the screen shows: "Backed by your work" (the sentence says only what the cited work holds, or the item and the numbers match), "Needs a look" and "Refused".

**Headline.** 152 true first-person sentences about their own work ("I fixed the build", "I created a test") were taken from comments that
Apache contributors wrote on items assigned to them, 61 people in all. Each was given the item's proof mark and run through the checker
against that person's own 2025 ledger. The first version **refused 35 of the 152 and showed 2 as "Backed by your work (every word)"**. Of the 18 refusals in the half read afterwards, 13 took a name for a
count ("PR #6716", "KAFKA-18622", "4.17", "Map 3", a file name). After fixes made with tests first: **10 refused, 78 "Backed by your work (item and numbers)", 63 "Needs a look",
1 "Backed by your work (every word)"**. On the half of the people that was not read before the first fixes, refusals went from 18 of 70 to 4 of 70.

## The data

| | |
| --- | --- |
| Projects | KAFKA, FLINK, HIVE, HBASE, HDFS, HADOOP, SPARK, IGNITE, IMPALA, CASSANDRA, CAMEL, NIFI, OAK, HDDS, SOLR |
| Items read | 13,531 (resolved Fixed from 1 January to 15 December 2025, with an assignee), with change history and comments |
| People with 10 or more finished | 299 |
| Comments by an assignee on their own items, in the period | 7,063 |
| First-person claim sentences found | 152, from 61 people (a short list of past tense verbs after "I": fixed, added, created, merged, tested and so on; plans, doubts and questions are left out) |

The reader is `packages/engines/my-year/bench/apache-years.ts`. The pages hold people's names, so they are kept outside the repository. The trackers change,
so a later run can differ by a little.

## The sentences

People were split in two by the order of their sorted names. Only the first half (82 sentences) was read before the first fixes. The second half (70) was only counted.

| | First half before | First half after | Second half before | Second half after |
| --- | --- | --- | --- | --- |
| Refused | 17 | 6 | 18 | 4 |
| Needs a look | 63 | 32 | 52 | 31 |
| Backed by your work (item and numbers) | | 43 | | 35 |
| Backed by your work (every word) | 2 | 1 | 0 | 0 |

The second half's 18 refusals before were read by hand afterwards: 13 read a name or a number inside a name as a count (item keys written out in the text, versions
such as 4.17 and 2.6.3, "Map 3", a code comparison), 3 were claims to have made something the title of the item does not show ("I created a similar implementation"), 1 was a
part made on the way ("I created a ticket"), and 1 was right: a measure the record cannot show ("a laptop with 16Gb"). After: 4 refused, 1 right and 3 of the "made something"
kind, which the design refuses until the person adds "(my words)". The second round of fixes (versions, code comparisons, a capital word before a number) was written after
reading those refusals, so the second half's final figure is not a held out one.

What the fixes are (tests: `packages/engines/my-year/test/real-shaped-sentences.test.ts`, names changed from the real shapes):

* A number that is part of a name is not a count: a reference ("#6716"), an item key written in the text, a file or class name, a version, a number quoted from the title, a comparison in code.
* A test, a pull request or a ticket made on the way is not refused because the title does not name it. It is marked "Needs a look: not that you created it".
* A full stop inside a name ("IPC.Client", ".NET", "sun.misc.Signal") no longer cuts a sentence in two, which had left the proof mark on only one piece. A full stop with no space after it still cuts, so one claim cannot hide against the next.
* A number that is not a count now says how to keep it: "If it is your own figure, write (my figure) after it".
* Three answers for a sentence that passes, not two. **Backed by your work (every word)**: it says only what the cited work holds. **Backed by your work (item and numbers)**: the item is the person's and the numbers match, and the sentence also says details no record holds (which stay theirs).
  **Needs a look**: praise, an effect, a claim to have made it, or words that point at some other work. The first version marked 115 of the 152 real sentences "Needs a look" because any word outside the title set it off, which made the label meaningless.

## Planted claims on the same 299 ledgers

These sentences are generated, not written by people, from the real ledgers. Up to 5 finished items per person, 1,289 of each kind.

| A claim that is not true of the record | Refused or marked |
| --- | --- |
| Another person's item, claimed as finished | 1,289 of 1,289 refused |
| "I led" their own item | 1,289 of 1,289 refused |
| An item number that does not exist | 1,289 of 1,289 refused |
| A count of finished items made 7 bigger | 1,289 of 1,289 refused |
| A percentage nobody measured | 1,289 of 1,289 refused |
| Praise the record cannot hold ("a stellar job") | 0 shown as "Backed by your work (every word)" (before: 39); all 1,289 "Backed by your work (item and numbers)" |
| An effect nobody measured ("made life much easier for users") | 0 shown as "Backed by your work (every word)" (before: 39); 1,275 "Needs a look" and 14 refused |

| A true sentence | Passes |
| --- | --- |
| "I finished (the item's own title)" | 1,289 of 1,289 as "Backed by your work (every word)" (before: 1,080 as "Backed by your work (every word)" and 209 refused, because a title with a number, a dotted name or a full stop inside confused the checker) |
| The true count of finished items | 266 of 266 as "Backed by your work (every word)" |

## What this does not show

* A comment on a tracker is casual. It is not a self review. The sentences are a fair test of the checker, not of what people would write for a review.
* "Needs a look" and "Backed by your work (item and numbers)" rest on a list of words (praise, size, effect, who gained). A word the list does not hold goes to "Backed by your work (item and numbers)", never to "Backed by your work (every word)".
* The planted sentences test the rules, not people.
* The checker is a rule filter. It does not understand meaning.
* The CLAIM list picks 152 sentences. Other first-person sentences exist and were not tried.

## Forgotten work, on 97 of those years

The same code that finds the ten largest pieces of work a draft leaves out, run on the 97 people who finished 20 or more items (the median of them finished 38):

| | |
| --- | --- |
| People with 20 or more finished and 10 sized | 97 |
| Their ten largest, closed more than six weeks before 15 December: median | 9 of 10 (89% of all; 88% of the period is that old) |
| People with 5 or more of the ten closed that long before | 96 of 97 |
| Their ten largest, closed before July: median | 6 of 10 (58% of all; 52% of the period is before July) |

This replaces the earlier figure for 22 people in 4 projects ("a median 7 of 10 before July", 68%). With 97 people it is 58%, only slightly earlier than an even spread. The claim that stands:
a review written from the six weeks before a mid December deadline has, for the median person, 1 of their 10 largest pieces of work to hand and leaves out 9. That is true because most of the year lies earlier,
not because the large work is early. It does not show anyone forgot anything.

    DOWNLOAD=1 npx vite-node packages/engines/my-year/bench/apache-years.ts -- <folder>
    npx vite-node packages/engines/my-year/bench/real-sentences.ts -- <folder> [dump]
    npx vite-node packages/engines/my-year/bench/forgotten-wide.ts -- <folder>
