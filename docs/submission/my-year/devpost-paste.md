It is the second week of December. Your review is due on Friday. You remember November well. The pricing work you closed in March is gone, and nobody will credit it.

My Year counts your own finished work in Jira and checks each line of a draft against it: the item and the numbers, not the whole sentence. Write "I built the supplier onboarding [SAM-101]" and it answers "Needs a look: the work shows it was yours, not that you built it. Keep it if that is true, or add (my words)". Add the words, and the line is backed by your work, marked as yours for every reader. Only you see it.

In the gallery, picture 1: The year as a ring, with the draft and what it leaves out

**For:** anyone who writes their own performance review from work kept in Jira.

**Try it:** install as a site admin, open My Year, press "See a starter year", read the headline, then add "I led the contract renewal [PG-999]" in the Draft tab.

**What the site needs:** a Jira Cloud site admin to install. The agent and outside tools need Rovo on (Atlassian: "you must have Rovo activated"), and an admin turns outside tools on under Connected apps. Confluence is optional. Screens work without Rovo.

## Judging criteria at a glance

**Technological Implementation.** A sentence checker backs only what the ledger shows: 79 of 152 real sentences were backed, and 1 of them is word for word (the other 78 match the item and the numbers).

**Design.** One year ring, then Draft, Forgotten work and Export, one main button at a time, and the work each sentence cites under it.

**Potential Impact.** No team uses it yet, so there is no before and after. Proxy: on 30 real days in 15 public Apache trackers, a 7 day draft misses a median 4 of 5 of the largest items.

**Innovation/Idea.** The proof gate comes before the writing: only the person can mark a claim "(my words)", and the assistant cannot.

**Presentation.** One refusal, "I led the contract renewal [PG-999]" answered "PG-999 is not in your ledger", shows what the app is for.

## The closest neighbours, and what we did not find in them

Read from their public pages in December 2026. A search that finds nothing is not proof that a feature does not exist.

- **Atlassian's own summaries.** [Jira's AI work summaries](https://support.atlassian.com/jira-cloud-android/docs/view-ai-generated-daily-overviews/) say the items shown are not a full list of your work. We found no proof for each sentence, and no refusal of a number the work does not show.
- **Review tools that draft from Jira.** [Confirm](https://www.confirm.com/integrations/jira) pulls Jira activity into a drafted self reflection (a vendor page). We found none that ties each sentence to the item that shows it, or lists the largest work a draft leaves out.

## Proof for judges

This adds what the lines above do not say. Open [`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/my-year/TEST-RUN.md) first: it is what ran.

### Technological Implementation

- **What it reads.** Jira search, comments, worklogs, change history and Confluence search, as the signed in person. A sentence checker ties each number to the thing it counts, and a claim such as "I built" must show in the title of the work it cites. "I led" is refused unless you add (my words): no work item can show it. It reads words, not meaning. Work moved in from another tool: An item that arrives already Done has no change history, and Jira cannot backdate one. It is counted when it is assigned to you and resolved in the period, by the day resolved, and marked "imported, no history". On the development site, 30 imported items spread over their own months and the count went from 26 to 56 (picture `19-real-year-live.png`).
- **On real sentences.** 152 first person claims by 61 Apache contributors, each checked against that person's own 2025 ledger (13,531 items, 299 people): 79 "Backed by your work" (1 of them word for word, 78 by item and numbers), 63 "Needs a look" and 10 Refused. The first version refused 35. Why so few are "every word": a real sentence nearly always adds words the title does not hold ("I fixed the flaky build"), so only a sentence made of the title's own words can be proved word for word. The 63 "Needs a look" are praise, an effect or "I built", which no record can show.
- **On false claims.** 1,289 planted false claims of each kind (another person's item, "I led", a made up item, a bigger count, an unmeasured percentage) were all refused, and no planted praise was shown as proved.
- **Three answers.** "Backed by your work" (the item and the numbers hold; for 1 sentence every word is the title's, for the rest the other words are the writer's), "Needs a look" (praise, an effect, a claim to have made it) and "Refused" (not in your ledger).
- **Proof.** 11 of 11 steps passed inside Forge on 9 December ([`PROOF.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/my-year/PROOF.md)). The method and what the fixes did not cover are in [`REAL-SENTENCES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/my-year/REAL-SENTENCES.md).

### Design

The year as a ring of twelve months, then Draft, Forgotten work and Export, with a next step on every tab. Each sentence says Backed by your work (with, in words, what it rests on), Needs a look or Refused, with the work it cites under it. "Start from my work" writes a first draft by plain code, so the app is useful with the assistant off.

### Potential Impact

People who write reviews say it in public. On the Atlassian Community: "I could not remember anything I'd worked on longer than 3 months ago, in any level of detail" ([How I use Trello & Butler to track and report on my work](https://community.atlassian.com/t5/Trello-articles/How-I-use-Trello-amp-Butler-to-track-and-report-on-my-work/ba-p/2078243)). Julia Evans, an engineer: "wait, what did I do in the last 6 months?" ... "I forgot what cool stuff I actually did" ([Get your work recognized: write a brag document](https://jvns.ca/blog/brag-documents/)). Another Community member: "It's Performance Review time and I'd like to tell my boss how many tickets I worked on" ([the question](https://community.atlassian.com/forums/Jira-questions/How-to-find-tickets-that-were-once-assigned-to-me-but-aren-t-now/qaq-p/2223957)).

How much would a memory draft miss? This is an estimate, not a count of forgetting. On a real 30 days from the public trackers of 15 Apache projects (16 November to 15 December 2025), a draft from the last 7 days misses a median of 4 of 5 of a person's largest items, and all 22 of 22 people miss at least one. The middle person finished 12 items in the 30 days, and the draft holds 3 of them. The "last 7 days" rule is ours ([`REAL-YEARS.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/my-year/REAL-YEARS.md), [`real-thirty-days.json`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/my-year/real-thirty-days.json)). On a whole year, for 97 real people, 6 of their 10 largest items closed before July ([`REAL-SENTENCES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/my-year/REAL-SENTENCES.md)); we do not claim more from that.

The real-year picture from the development site (30 work items moved in already done, 56 finished in all, spread over their months) is `stills/19-real-year-live.png`.

### Innovation/Idea

Review tools show tickets beside a blank box, or let a model write freely. Here code checks every mark, number and claim before a sentence can be saved or exported, and only the person can mark a claim as their own: under a proved sentence they press "Say it stronger" and write what the work changed, and get one sentence with "(my words)" after it. The assistant cannot do this. Example refusals are in [`CHECKER.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/my-year/CHECKER.md).

### Presentation

The example year opens on "You finished 143 things this year. Your draft leaves out 5 of your 10 largest pieces of work, all from before June." The gallery shows these in that order.

## What it does

1. Lists what you did in a year, half, quarter, 30 days or since a date. Work is finished when you moved it to done, or it was assigned to you when it was closed.
2. Drafts a section, by plain code or by the Rovo agent (5 actions, 3 skills, and 4 read tools through the Rovo MCP module; picture `20-rovo-chat.png`), with a proof mark on each sentence, and shows which of the 10 largest items the draft does not name.
3. Takes your firm's own questions, and lets you note a line from any work item with "Add to my review".
4. Copies the draft, or writes it to a Confluence page your manager can open. Both refuse while a sentence is refused.

## One draft, from memory to the whole year

The starter year inside the app is made up, so anyone can try it without work of their own, and a test holds the quoted sentences to what the code answers ([`CHECKER.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/my-year/CHECKER.md)).

A review written from memory keeps to recent months. Its first lines are all from June on: "I delivered the travel policy review notes [SAM-106].", then the new starter pack and the budget forecast. Open "Forgotten work" and the ten largest pieces of the year are listed by size, five of them marked "missing". Those five run from January to May. Press "Add to draft" and the largest of them goes back in with its proof: "I finished the supplier onboarding rewrite [SAM-101]." and the two after it.

Then the writer makes it their own. Under a line the work backs, "Say it stronger" asks what the work changed. Whatever they type goes in with "(my words)" after it, so a manager reading the page can tell which part Jira shows and which part the person says. A number of their own is refused until they write "(my figure)" after it.

## What a year looks like when you stop guessing

We read public Jira trackers with the app's own code, and picked one year by a rule rather than by eye. From 15 Apache projects, 90 people had finished 20 things or more with 10 or more we could size, and we took the middle one by number finished ([`REAL-YEARS.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/my-year/REAL-YEARS.md)). That person finished 38 things in 2025 up to 15 December. Only 4 of them closed in the last six weeks, and only 1 of their 10 largest did. Their five largest, in days spent in progress, ran 121, 58, 31, 22 and 10, closed in June, November, January, August and February. 8 of the 10 largest closed before July. Not every year looks like this: in a busier one from the same read, only 4 of the 10 did. No name, title or work item number is kept with these figures.

## What one count reads, and what it admits it did not

A count reads up to 1,000 items for each question it asks Jira. Comments and time logged are expensive reads that every site shares, so one count reads them for at most 500 items, comments first. When something is left out, the page says so right under the headline. It starts "Could not read:" and names what was left out, for example comments past the first 500 items, which then count as touched only. A count that is cut short never reads as a smaller year without telling you.

Each person gets 6 full counts a day. A count is kept for 10 minutes, so moving between tabs does not run it again (the limits are written in [`read.ts`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/my-year/src/read.ts), [`jql.ts`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/packages/engines/my-year/src/jql.ts) and [`store.ts`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/my-year/src/store.ts) in the code repository). Writing the draft to a page checks every sentence against that count first, and if the work cannot be read the page is not written, with "Not exported" and the reason.

## What it will not do

It will not take a number it cannot find. "I closed 200 tickets [SAM-101]." is answered "The number 200 is not a count in your ledger". It will not take a word the record cannot show: a boast that you did it single handedly is refused.

## Private by design

No manager view, no ranking, no team total. Every read runs as the signed in person, and your draft is kept under your account until you erase it or leave it for 365 days. The write permissions are used only to make and remove the starter project on an empty site, and to send the weekly reminder if you turn it on.

## What is not built

The check reads words, not meaning. The Teamwork Graph is not used: Atlassian's gateway refused every query on the live site ("DataFetchingException: Permission checks are temporarily unavailable. Please retry after a short delay."), so it is off, the app asks for no Graph permission, and we do not enter that prize.

## Proof in this folder

[`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/my-year/TEST-RUN.md) (557 tests, 11 steps inside Forge, the real data runs in short) and [`REAL-SENTENCES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/my-year/REAL-SENTENCES.md). The rest is detail: [`PROOF.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/my-year/PROOF.md), [`REAL-YEARS.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/my-year/REAL-YEARS.md), [`real-years-three.json`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/my-year/real-years-three.json), [`CHECKER.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/my-year/CHECKER.md).

## Fair use

The app is free, so the server counts what each site uses and stops at 500 GB seconds a month (memory used, times the seconds it runs). Past the limit it reads nothing from Jira, and a person can still read and erase their draft.

The sums: the app runs at 512 MB. One count of a year on our test site took 13.8 seconds (picture `19-real-year-live.png`), which is about 7 GB seconds, so a site has room for about 70 counts that size in a month. Atlassian gives an app 200,000 GB seconds a month free and charges $0.000025 for each one after that. That is 400 sites using their whole limit before anything is paid, and about $0.0125 a month for each full site past that (the sum is written in [`fairuse.ts`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/my-year/src/fairuse.ts) in the code repository).

## Built with

Atlassian Forge, Jira, Confluence, Rovo agent, Rovo actions, Rovo skills, Rovo MCP, Forge Custom UI, Forge Key Value Store, Forge scheduled triggers, Jira REST API, Confluence REST API, JQL, CQL, React, TypeScript, Node.js, Vite, Vitest.

## Category and bonus prizes

Category: Apps for Business Teams. Bonus prize: Best Agents. Its Rovo agent drafts a review section with a proof mark on each sentence (5 actions, 3 skills, and 4 read tools through the Rovo MCP module).
