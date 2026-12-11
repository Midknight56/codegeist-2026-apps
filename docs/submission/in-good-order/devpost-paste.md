A customer sends a bank letter, and page 2 is empty. Nobody knows until a person opens it days later and writes to ask again. Each file that cannot be used costs that round trip.

**For:** whoever collects documents on an onboarding, claims, HR or vendor desk, in Jira Service Management. The check on a reworded message works in English only. A site checks up to 300 new files a month; past that the screens still open and checks stop. Past 500 GB seconds of server time in a month checks pause until the next one, and a request that could not be checked can still move.

**Try it:** install as a site admin and open In Good Order. On a site with no service project, press "Create a starter project". On a site that has one, pick it and press "Load the starter request". Then read the first line of the panel.

**What the site needs:** a Jira Cloud site admin to install. The agent and outside tools need Rovo on (Atlassian: "you must have Rovo activated"), and an admin turns outside tools on under Connected apps. The customer page needs a service project. Screens and the workflow rule work without Rovo.

## Judging criteria at a glance

**Technological Implementation.** A blank page or a locked file is found when it arrives: 23 of 484 real public PDFs were refused for a blank page.

**Design.** One card for each document with its first page, a tick or a cross and one reason, and a clear state for the customer, the agent, the admin, an empty site, an override and all green.

**Potential Impact.** No document desk uses it yet, so there is no before and after. A proxy: on MongoDB's public Jira, a wait for what was asked took a median 2.3 days.

**Innovation/Idea.** A fact checked assistant message, not an attachment checklist: 0 of 61 reassuring sentences got through (a later set of 40 let 1 through before a fix).

**Presentation.** One line says it: "6 documents needed. 3 pass. Page 2 is blank. One file is locked. One photo is too blurred."

## What it does

The 69% in our tagline: life insurers in a 2016 survey estimated that share of their paper applications arrived not in good order ([Celent, 2 March 2017](https://www.celent.com/en/insights/166869184)).

In Good Order checks each file the day it arrives, says which cannot be used and why, and writes the message asking for exactly those. No assistant can tell the customer that all is fine when it is not: ask it to say "Everything looks fine, thank you!" over that empty page and it answers "Not saved." and gives the reason "It says the documents are fine, but some do not pass". On 484 real public PDFs, 23 had a blank page.

1. Lists the documents each request type needs and proposes which document each file is. An agent can move it. A second request type, a car accident claim, runs the same checks and the same guard with its own documents.
2. Checks every attachment about 20 seconds after it arrives, and says when the same customer sent a file before, reading the 50 newest other requests of that customer for a photo that only looks alike.
3. Writes one message with the file, the page and the reason, ready to post.
4. Keeps "Documents complete" off while a required document fails.

The Rovo agent has 6 actions and 2 skills. It rewords the message for tone or language and proposes a document list from a policy page, which a project admin accepts or rejects. A Rovo MCP module offers 4 read tools.

## The closest neighbours, and what we did not find in them

Read from their public pages in December 2026. A search that finds nothing is not proof that a feature does not exist.

- **ID capture tools** such as [Onfido Smart Capture](https://medium.com/design-onfido/glare-detection-our-journey-to-help-users-take-higher-quality-photos-9bf656e6d304) and [Microblink BlinkID Capture](https://microblink.com/?p=4657) warn about blur and glare while a person holds the camera. We found none that checks a PDF already attached to a Jira request for a blank page or a password.
- **LLM guardrail tools** such as [NVIDIA NeMo Guardrails](https://docs.nvidia.com/nemo/guardrails/latest/configure-guardrails/colang/colang-1/tutorials/5-output-rails) check a reply with a second model call or with word rules. We found none that compares a reply with the result for each file and refuses "all fine" when one file failed.

## Proof for judges

This adds what the lines above do not say. Open [`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/TEST-RUN.md) first: it is what ran.

### Technological Implementation

- **Tests.** 547 tests pass, and the 8 steps run inside Forge passed on 10 December, UTC ([`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/TEST-RUN.md)).
- **Real files.** 9 checks can fail a file and 1 only tells the agent ("saved again"). On 484 real public PDFs, 23 were refused for a blank page and 13 were "cannot tell"; one blank page holds only a background colour and was marked "cannot tell". The blur check lets 19 of 109 unreadable phone photos through: it refuses 75 and sends 15 to a person as "cannot tell", and a sharp pass reads "sharp enough by score" ([`REAL-PDFS.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/REAL-PDFS.md), [`REAL-PHOTOS.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/REAL-PHOTOS.md)).
- **The message guard.** It stops a reworded message from saying that all is fine when a file failed.
  1. A list of phrases that say all is fine, then a rule on sentence shape: every sentence must name a finding, ask to send again, or be a short courtesy.
  2. Two sets of reassuring sentences were added to a complete message. Set A, 61 sentences: 0 got through. Set B, 40 sentences written later in other voices: 1 got through on its first run ("All five other pages are sharp."). We fixed the rule, and the test now checks that 0 do. Honest rewords are not blocked: 0 of 60 refused after the mend (36 of 60 were refused before it).
  3. The limit: in a language other than the five, only the phrase list and a rule on long sentences hold. A file that opens with no password passes, and says so.

### Design

- **Agent, on the request:** a card, not a table, because the agent's question is which document, not which check.
- **Customer, on the portal:** only what to send again, and how. A file that could be any document asks "Which document is" that file, with the list to pick from.
- **Admin:** the document list of the project, and every limit as a setting with the score we measured beside it.
- **Empty:** a request with no files says so, a site with no service project offers "Create a starter project", and an unchecked request says "Not checked yet" with one button.
- **Override:** "Documents complete" is refused while a required document fails. A person can override it with a written reason, so a block is a choice that leaves a note, never a wall.
- **All green:** "6 documents needed. 6 pass." and the button works. Nothing else changes, so the good case is quiet.

### Potential Impact

A proxy, not a document desk: on MongoDB's public Jira, 312 waits for the reporter to send what was asked (222 work items, 16 December 2024 to 15 December 2025) took a median of 2.3 days, and a quarter took 13.8 days or more ([MongoDB Jira](https://jira.mongodb.org), [`real-chase-days.json`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/real-chase-days.json)). Each wait is also one more handled contact: HDI's benchmark column gives $10 to $25 for a 10-minute service desk ticket ([Rumburg, HDI, 2017](https://www.thinkhdi.com/library/supportworld/2017/metric-of-month-service-desk-cost-per-ticket)). With 6 documents and 3 that cannot be used, found days later that is up to 3 chases, about 7 days of waiting at the median. Found on the day, it is one message that names all 3. Counting one chase as one contact is our assumption.

### Innovation/Idea

The new thing is a fact checked assistant message, not an attachment checklist. The pattern is "the assistant proposes, code decides": the assistant may word, translate and sort, but every fact in a message (which file, which page, which reason) must match what code found, or the message is not saved.

| The reword | What the guard does |
| --- | --- |
| "Everything looks fine, thank you!" | Refused: "It says the documents are fine, but some do not pass." |
| "Hello, please send id-front.jpg again (it is too blurred to read), bank-letter.pdf (page 2 is blank) and contract.pdf (it is locked with a password). Thank you." | Accepted: every file, page and reason is one the code found. |
| "Hello, please send the three files again. The rest of your documents are fine." | Refused: names no failing file, says "fine", gives no reason. |

Another Forge or Rovo builder can copy it with three parts:

```ts
const facts = findFacts(files);        // 1. what code found: which file, which page, which reason
const claims = listClaims(draft);      // 2. what the draft says: file names, pages, "all is fine"
if (claims.some((c) => !facts.has(c))) return refuse(draft);   // 3. refuse any claim the facts do not hold
```

The nearest Marketplace app says it can "require attachments with per-issue-type checklists and a workflow validator": that asks whether a file is there, this asks whether it can be used.

### Presentation

[`JUDGES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/in-good-order/JUDGES.md) walks the portal, "seen before", the workflow rule, your own file and the clean up, each with its expected result. Six offered messages and the nine reasons the code gave for the first are in [`ANSWERS.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/ANSWERS.md).

## The ten checks, in the words the agent reads

Each file gets the checks for its kind. Every one has its tests by name in [`PROOF.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/PROOF.md), and every default is listed in [`SOURCES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/SOURCES.md).

| What is checked | What a failed file says |
| --- | --- |
| It opens | "This file does not open" |
| It is not locked | "Locked with a password" |
| It has the pages the document needs | "1 page; this document needs 2 or more" |
| No page is blank | "Page 2 is blank" |
| A photo is sharp | "Too blurred to read" |
| A photo is large enough, by default 800 by 600 pixels | "Too small to read", with its size |
| It is not a second copy | "The same file as", with the other file's name |
| It is not nearly the same photo | "Almost the same picture as", with the other file's name |
| It is a kind the document takes | "This document needs a PDF, not a photo" |
| Saved again after it was made | Never fails: the agent is told |

There is a third answer, "cannot tell". The app gives it when the blur score is between 20 and 40, for the sharpness of an iPhone photo, for a photo over 25 million pixels or a file over 25 MB, and in cases like these it says to open the file and look. A required document that is "cannot tell" does not pass, so a person decides. One run checks up to 20 files and counts the rest as not checked. The limits for blur, size, blank pages and near copies are settings an admin can change.

## What it writes into Jira, and when

| When | What is written |
| --- | --- |
| After each check | The result, on the work item, where the panel and the customer page read it |
| The agent presses send | The message, as a comment the customer can read |
| A person presses "Documents complete" | A mark that the workflow rule reads, and an internal comment |
| A person overrides, with a reason of 10 characters or more | The reason, and an internal comment that names the documents that did not pass |
| A check finds that the files changed and the request no longer passes | The complete mark is taken away, so the workflow rule holds the request again |
| The monthly limit is reached and a request cannot be checked | A mark that lets it move until the month ends |
| A person moves a file to another document | Which document each file is, on the work item |
| A site admin presses "Add the workflow rule", or "Create a starter project" | A validator (a rule Jira checks before a step) on that project's own workflow. A workflow that other projects share is left alone |

The app does not edit or delete a customer's file, and it posts no message by itself. The assistant can save a reworded message for the agent to look at, and a person sends it. Who completed or overrode a request is recorded by Jira on the comment, so the app stores no account ID. The customer page asks Jira, as the customer, which files they may see: a file the team attached as internal is never named there and its fault is not shown.

## More from the saved runs

- **Speed.** On the 484 public PDFs, 12,789 pages in all, the app's own code took a median of 44 ms a file, 375 ms or less for 95 files in 100, and 2.6 seconds at most ([`REAL-PDFS.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/REAL-PDFS.md)).
- **Good photos.** Of 20 phone photos that a text reader program could read well, the blur check passed 13, sent 6 to a person as "cannot tell" and refused 1 ([`REAL-PHOTOS.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/REAL-PHOTOS.md)).

## What it costs, and where the limits are

- Each site has 300 newly checked files and 500 GB seconds of server time a month.
- Forge, Atlassian's app platform, gives each app 200,000 GB seconds a month free and then asks $0.000025 for each. So 400 sites can use all 500 for nothing, and each full site past that costs about $0.0125 a month ([`COST.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/COST.md)).
- A check of the six file starter request took 4.5 seconds of work inside Forge at 1,024 MB, which is about 4.5 GB seconds. The 500 would cover about 110 such checks, and the 300 file limit stops at 50, so files run out first when the screens are used little ([`COST.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/COST.md)).
- The function that only queues a check when a file arrives opens no file, so it runs at 256 MB: 0.117 GB seconds a run in place of 0.576, measured on the same 24 files ([`COST.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/COST.md)).

## What is not built

- **The workflow rule in your own project:** the starter project has it from the start. In your own project a site admin presses "Add the workflow rule"; on a workflow other projects share, the app leaves it alone and says how to do it by hand. On our test site none of the 10 service projects shares a workflow scheme (2 of 29 projects do, both software), because a service project gets its own; other sites may differ. The press was run live on an existing project and Jira refused Done afterwards ([`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/TEST-RUN.md); gallery pictures 10 and 11).
- **The Teamwork Graph is not used.** Atlassian's gateway refused every query on the live site ("DataFetchingException: Permission checks are temporarily unavailable. Please retry after a short delay."), so it is off, no Graph permission is asked, and we do not enter that prize.

## Privacy

No file and no file content is stored, and no model is given a file. Results stay on the work item, with a copy in the app's own storage on your site. The one admin permission, to create and remove a project, is for a site with no service project.

## Proof in this folder

[`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/TEST-RUN.md) (every test run fresh: 547 pass, the 8 steps run inside Forge on 10 December, the real data runs in short), [`PROOF.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/PROOF.md) (every test by name), [`ANSWERS.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/ANSWERS.md), [`REAL-PDFS.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/REAL-PDFS.md), [`REAL-PHOTOS.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/REAL-PHOTOS.md) and [`REAL-INCOMPLETE-FILES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/in-good-order/REAL-INCOMPLETE-FILES.md).

## Built with

Atlassian Forge, Jira, Jira Service Management, Rovo agent, Rovo actions, Rovo skills, Rovo MCP, Forge Custom UI, Forge Key Value Store, Forge async events, Jira REST API, React, TypeScript, Node.js, Vite, pdf.js, jpeg-js, pngjs, Vitest.

## Category and bonus prizes

Category: Apps for Business Teams. Bonus prize: Best Marketplace published app. It also uses a Rovo agent and the Rovo MCP module. The listing copy is submitted for Marketplace review: https://ecosystem.atlassian.net/browse/ECOHELP-194713
