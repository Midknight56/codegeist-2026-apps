# Test run

Run on 2026-12-10 (UTC) with `npx vitest run apps/support-clock packages/engines/support-clock`: 425 passed, 0 not passed, in 37 files.

| Folder | Files | Passed | Not passed |
| --- | --- | --- | --- |
| apps/support-clock | 30 | 290 | 0 |
| packages/engines/support-clock | 7 | 135 | 0 |

| File | Passed |
| --- | --- |
| apps/support-clock/test/add-tab-and-sample-day.test.ts | 6 |
| apps/support-clock/test/agent-and-adding.test.ts | 16 |
| apps/support-clock/test/board.test.ts | 11 |
| apps/support-clock/test/card-words-and-lanes.test.ts | 5 |
| apps/support-clock/test/cards-and-file-check.test.ts | 11 |
| apps/support-clock/test/doc-counts.test.ts | 7 |
| apps/support-clock/test/ended-words-and-first-button.test.ts | 4 |
| apps/support-clock/test/exceptions-and-panel.test.ts | 8 |
| apps/support-clock/test/fair-use.test.ts | 7 |
| apps/support-clock/test/first-minute.test.ts | 4 |
| apps/support-clock/test/first-preview.test.ts | 2 |
| apps/support-clock/test/first-screen-one-action.test.ts | 3 |
| apps/support-clock/test/forget.test.ts | 2 |
| apps/support-clock/test/labels-and-time.test.ts | 2 |
| apps/support-clock/test/no-film-tools.test.ts | 1 |
| apps/support-clock/test/one-way-in.test.ts | 3 |
| apps/support-clock/test/own-project-start.test.ts | 6 |
| apps/support-clock/test/pictures-match-the-code.test.ts | 3 |
| apps/support-clock/test/pr-check-is-current.test.ts | 1 |
| apps/support-clock/test/pull-request-check.test.ts | 8 |
| apps/support-clock/test/real-read.test.ts | 6 |
| apps/support-clock/test/register-and-view.test.ts | 14 |
| apps/support-clock/test/restart.test.ts | 5 |
| apps/support-clock/test/rovo.test.ts | 30 |
| apps/support-clock/test/scopes.test.ts | 10 |
| apps/support-clock/test/server.test.ts | 93 |
| apps/support-clock/test/signed-answer.test.ts | 6 |
| apps/support-clock/test/styles.test.ts | 1 |
| apps/support-clock/test/templates.test.ts | 3 |
| apps/support-clock/test/text.test.ts | 12 |
| packages/engines/support-clock/test/agent-proposals.test.ts | 28 |
| packages/engines/support-clock/test/clock.test.ts | 37 |
| packages/engines/support-clock/test/eol.test.ts | 14 |
| packages/engines/support-clock/test/files.test.ts | 19 |
| packages/engines/support-clock/test/more-file-kinds.test.ts | 5 |
| packages/engines/support-clock/test/more-files.test.ts | 5 |
| packages/engines/support-clock/test/real-container-files.test.ts | 27 |

## What ran where

Every test above runs in Node with Vitest, against a fake Jira, a fake Forge and a saved copy of the public list: they are mocks. The "Real run" sections below are not: one re-reads 214 saved lines of real Dockerfiles, and one runs the pull request check against the live public list at endoflife.date. No test here ran on a real Jira site. The starter project and the Rovo chat were used by hand on a real Jira site.

## What the server refuses, from the same run

| Test | Result |
| --- | --- |
| a save made from an older list is refused; a save from the current one is taken | passed |
| a person who is not an administrator cannot add an exception | passed |
| the approver of an exception is who the server says it is, not the typed text | passed |
| an exception that is saved cannot be rewritten by a client | passed |
| refuses a release out of support, and a work item it did not open | passed |
| refuses an exception with no reason, a bad date or one past the limit | passed |
| a screen cannot plant a name or an account id on a request | passed |
| a product that is not in the public list is not stored (so it never leaves for the list) | passed |
| a real work item is not deleted even when somebody marks a sample and removes it | passed |

## Real run: The file reader run again on 214 saved Dockerfile lines of real projects (public-repos.json)

Command: `npx vite-node apps/support-clock/tools/reread-saved.ts`, run on 2026-12-10.

```text
Saved Dockerfile FROM lines that name a version (variables are left out, they need the lines before them): 214. Read again by the reader: 213 give the same version, 1 differ.
maybe-finance/maybe: FROM registry.docker.com/library/ruby:$RUBY_VERSION-slim

Five of them, past their end of support on the day of the run (10 Dec 2026):
- AlexsJones/llmfit Dockerfile line 4: FROM node:20-slim: nodejs 20, support ended 2026-04-30
- AlexsJones/llmfit Dockerfile line 29: FROM rust:1.95-slim-bookworm: rust 1.95, support ended 2026-05-28
- ChatGPTNextWeb/NextChat Dockerfile line 1: FROM node:18-alpine: nodejs 18, support ended 2025-04-30
- GyulyVGC/sniffnet Dockerfile line 1: FROM rust:1.99.1-slim-bookworm: rust 1.99.1, support ended 2026-11-12
- aaif-goose/goose Dockerfile line 6: FROM rust:1.82-bookworm: rust 1.82, support ended 2024-11-28

package.json: 508 saved lines, 508 give the same product and version when read again, 0 differ, 0 could not be rebuilt from the saved words.
go.mod: 75 saved lines, 75 give the same product and version when read again, 0 differ, 0 could not be rebuilt from the saved words.
.nvmrc: 98 saved lines, 98 give the same product and version when read again, 0 differ, 0 could not be rebuilt from the saved words.
.python-version: 33 saved lines, 33 give the same product and version when read again, 0 differ, 0 could not be rebuilt from the saved words.
pyproject.toml: 131 saved lines, 123 give the same product and version when read again, 0 differ, 8 could not be rebuilt from the saved words.
```

## Real run: The pull request check on a Dockerfile with one signed and one unsigned runtime, reading the public list live. It exits with 1, so a pipeline stops

Command: `node apps/support-clock/tools/check-pull-request.mjs --register docs/submission/support-clock/pr-check/register.csv --today 2026-12-15 docs/submission/support-clock/pr-check/Dockerfile`, run on 2026-12-10.

```text
pass  docs/submission/support-clock/pr-check/Dockerfile Dockerfile line 1: FROM node:20-alpine: Do not start anything new on it. Dana Okafor signed for Node.js 20 on the billing service only, until 2027-03-15: "The vendor ships the fix in March". Use 22 (long-term support, supported until 2027-04-30).
FAIL  docs/submission/support-clock/pr-check/Dockerfile Dockerfile line 2: FROM postgres:13: Do not use. Support ended 2025-11-13 and nobody has signed for it. Use 15 (supported until 2027-11-11).
2 runtimes read. 2 past end of support, 1 signed for, 1 not signed for.
Not passed: a runtime past its end of support has no signature on the register.

exit code: 1
```

## A real run on a real Jira site

Done by hand on a free developer site. A record names its picture where there is one.

### The record live-run-2026-12-09-rovo.txt

```text
Support Clock, the agent in the Rovo chat on a real Jira Cloud site (production install, after the app.rovo deploy), 9 Dec 2026 about 21:11 UTC, asked by hand once.
The signer's name is shown as <signer> here and pixelated in the picture.
Question: "Check this Dockerfile: FROM node:20-alpine"
Answer, word for word: "1 runtime read in Dockerfile. 1 past end of support, 1 of them held by an exception. Dockerfile line 1: FROM node:20-alpine Do not start anything new on it. <signer> signed for Node.js 20 on the billing service only, until 2027-03-15: "The vendor ships the fix in March". Use 22 (long-term support, supported until 2027-04-30)."
Picture: stills/20-rovo-chat.png
```

### The record live-run-2026-12-09.txt

```text
Support Clock on a real Jira Cloud site (free developer site, production install), done by hand. Dates and times are UTC.
The signer's name is shown as <signer> here and hidden in the pictures.

The change, 9 Dec 2026 about 6:55 PM: opened the card "Node.js 20 on the billing service" (SCDEMO-1, support ended 30 Apr 2026), pressed Exception,
reason "The vendor ships the fix in March", ends on 15 Mar 2027 (the date the form offered), Save the exception.
The site already held the starter data and one earlier exception (PostgreSQL 13 behind billing, until 15 Mar 2027).

The pictures, 10 Dec 2026 about 2:30 AM, build from main d43a0d22:
Board: "61 components. 12 are past end of support. 9 more end within 90 days." and "12 past support with nobody's name on it. 2 signed for."
Button "Review the 12 past support items".
Picture: stills/22-real-site-starter-board.png
The card: "Exception until 15 Mar 2027, approved by <signer>".
Picture: stills/23-real-site-exception-signed.png
Check a file, file name Dockerfile, three lines: FROM node:20-alpine / FROM postgres:13 / FROM python:3.9-slim. Pressed Check it.
Answer, word for word:
"3 runtimes read in Dockerfile. 3 past end of support, 2 of them held by an exception."
Node.js 20, line 1: "Do not start anything new on it. <signer> signed for Node.js 20 on the billing service only, until 15 Mar 2027: "The vendor ships the fix in March". Use 22 (long-term support, supported until 30 Apr 2027)." Support ended on 30 Apr 2026.
PostgreSQL 13, line 2: "Do not start anything new on it. <signer> signed for PostgreSQL 13 behind billing only, until 15 Mar 2027: "Billing moves to PostgreSQL 17 in the March release; vendor extended support bought until then". Use 15 (supported until 11 Nov 2027)." Support ended on 13 Nov 2025.
Python 3.9, line 3: "Do not use. Support ended 31 Oct 2025 and nobody has signed for it. Use 3.11 (supported until 31 Oct 2027)."
Picture: stills/24-real-site-check-a-file.png
```
