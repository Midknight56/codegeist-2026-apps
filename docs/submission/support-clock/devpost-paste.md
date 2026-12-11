Teams keep running software that no longer gets security fixes, because nobody has to say yes to it. Support Clock is a register inside Jira, on Atlassian Forge with a Rovo agent: it makes someone sign for each old runtime, and tells your coding assistant that name before it writes a Dockerfile. It is for the operations lead who answers for what the company runs. Why it matters: an unsupported runtime gets no security fixes, and Datadog's State of DevSecOps 2026 found about a tenth of services on an end of life language or runtime.

Try it: install, press "Create a starter project and load it", record one exception on a red card, then check `FROM node:20-alpine` under "Check a file". A short path and a full walk are in the [JUDGES.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/support-clock/JUDGES.md) file of the code repository.

**What the site needs:** Jira Cloud, and an organization admin to install (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"). The agent and outside tools need Rovo on (Atlassian: "you must have Rovo activated"), and an admin turns outside tools on under Connected apps. No screen calls Rovo.

The first picture of the gallery shows the same two Dockerfile lines without Support Clock and, below, with it: "Do not start anything new on it. Dana Okafor signed for Node.js 20 on the billing service only, until 2027-03-15", and "Do not use" where nobody signed.

## Judging criteria at a glance

**Technological Implementation.** A date reader that uses the end date and never the "maintained" flag, file readers, a server check that only an administrator signs, and an answer an assistant can read. A pull request check that fails on a past support line nobody signed. 425 tests.

**Design.** A board of seven lanes, one button to start, and a red card that closes three ways: upgraded, retired, or signed for. The starter day is on screen: the board counts from 15 December 2026, the day the starter data was made for, and the Today button counts from today.

**Potential Impact.** Of 260 popular projects that name what they run, 61 name a version past its end of support, each line linked to its commit. It measures open source projects on GitHub, not Jira teams, and we have no Jira side figure.

**Innovation/Idea.** The signature travels to the coding assistant and to the pull request check, so the next runtime choice sees a name or "Do not use". The nearest tools are Snyk's ignores with an expiry date, Dependency-Track policy suppression, Port scorecards, and risk registers in governance, risk and compliance tools: each records that a risk was accepted, for a person to read. None of them hands the name and the end date to the coding assistant before it writes the file, and none fails a pull request on a runtime past support that nobody signed for. Both are what Support Clock adds.

**Presentation.** One moment carries it: a runtime about to be written into a file. The first picture shows it, and the try path in [JUDGES.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/support-clock/JUDGES.md) is short and lists each press with the result to expect.

## How a runtime gets an owner

1. A person types what the company runs ("postgres 16"), pastes a table, or drops many project files at once. Each item gets the public support end date of its release, with the list it came from and the day it was read.
2. The board shows five lanes by days left, a lane for items with no published date (never read as fine), and a lane for items held by a signed exception. One line says how many are past support with nobody's name on them.
3. A red card ends in one of three ways: upgraded to a release in support, retired with the record kept, or an exception. A member can ask for an exception and only an administrator approves it. The server writes the administrator's name and the day.
4. A signed exception holds the card until its end date. When the day passes the card turns red again and its work item gets one comment for that end date.
5. The signature travels. A coding assistant calls the check before it writes a Dockerfile, and a pipeline can run [`check-pull-request.mjs`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/support-clock/tools/check-pull-request.mjs) on the files of a pull request. Both get the same words, written by code.
6. For a product the public list does not have, a person types the date they were told with a link to where it came from. Removal of the starter data takes only what the starter data made.

## Who uses it, and when

The operations lead opens the board once a week and reads one line: how many runtimes are past support with nobody's name on them. A team member who wants to keep an old runtime asks for an exception from its card and gives a reason. A Jira administrator approves or declines it. A person who writes a Dockerfile, or an assistant that writes it for them, runs the check first. An auditor takes away the register as a file ("Copy the register (CSV)"), with every decision, who made it and until when.

## One signature, followed on a real site

This is one run on a real Jira site, written down as it happened ([`records/live-run-2026-12-09.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/support-clock/records/live-run-2026-12-09.txt) in the code repository). The pictures are stills 22, 23 and 24.

The register already held the starter data and one signed exception, for PostgreSQL 13 behind billing. A person opened the red card "Node.js 20 on the billing service", whose support ended on 30 April 2026. They pressed Exception, typed "The vendor ships the fix in March", kept the end date the form offered, 15 March 2027, and saved. The card then read "Exception until 15 Mar 2027", approved by that person.

The board, which counts from the starter day of 15 December 2026, then read "61 components. 12 are past end of support. 9 more end within 90 days." Under it: "12 past support with nobody's name on it. 2 signed for." The one line a manager reads each week moved the moment somebody took the risk on.

Next the same person ran Check a file on a three line Dockerfile. The answer was "3 runtimes read in Dockerfile. 3 past end of support, 2 of them held by an exception." For Node and for PostgreSQL it said not to start anything new, named who signed, for which component, until when and why, and which release to use instead. For Python 3.9, which nobody had signed for, it said "Do not use. Support ended 31 Oct 2025 and nobody has signed for it." and named 3.11, supported until 31 Oct 2027, as the release to move to.

That last line is the point. A signature covers the component it names and nothing else. The assistant that writes the next Dockerfile does not get to borrow it.

## What the check reads, and what it will not guess

Check a file and the coding assistant read the files a project already has: Dockerfile, a compose file, package.json, .nvmrc, .python-version, .ruby-version, runtime.txt, go.mod, pyproject.toml, pom.xml, a .csproj, Gemfile, an app manifest, and a software bill of materials in CycloneDX or SPDX form. One call takes a file of up to 50,000 characters and answers for the first 20 runtimes it finds in it ([`rovo.ts`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/support-clock/server/rovo.ts) in the code repository).

When it cannot tell, it says so. A tag that moves, such as "latest", names no release. A private image has no published end date. A variable with no default could be anything. Each of those gets a line that asks, never a line that passes. In the run over public projects, 573 lines were left unjudged for reasons like these ([`PUBLIC-REPOS.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/support-clock/PUBLIC-REPOS.md)).

Dates come from the public list at endoflife.date, and each card keeps the source and the day it was read.

## What the run over public projects taught us

The first pass of the reader over those projects judged 448 lines in 230 projects and found 39 with a version past support. Reading what it had missed led to five fixes: a default written for a variable is now read, Debian and Ubuntu release words are read, a tag with one number such as redis:7 follows the newest release of that number, more images are known, and text inside a container file is no longer mistaken for an image line. The same files then gave 652 lines in 260 projects, and 61 projects with a past version ([`PUBLIC-REPOS.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/support-clock/PUBLIC-REPOS.md)).

The spread by product is worth a look before you load your own list. Node: 17 of 237 lines past support. Python: 6 of 93. PostgreSQL: 3 of 46. Redis: 6 of 32. Rust: 20 of 23, because Rust supports only its newest release, so a pin a few weeks old already counts. That is why the report also gives the figure with Rust left out. Of the projects found, 27 had a version whose support ended more than a year before.

A second set of files names only the oldest version a project still accepts, such as the engines field in package.json. Those are counted apart: 140 of 385 projects still accept a release past support. That is a promise to users, not what runs, so the app does not mix the two.

To check the reader against its own output, 100 judged lines were drawn at random with a fixed seed and read beside the files. All 100 named the product and version written there.

## What it refuses, and why

A register is only worth something if it cannot be quietly rewritten. The server refuses these, each held by a named test ([`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/support-clock/TEST-RUN.md)):

1. The approver is whoever the server says is signed in, not a name typed in a box.
2. A saved exception cannot be rewritten quietly. A new reason or date needs an administrator again, and the server writes their name and the day.
3. An exception needs a reason, a real date, and an end no further than the limit in Settings, 180 days to start with.
4. A save made from an old copy of the list is refused, so two people cannot overwrite each other.
5. A product that is not in the public list is not stored, so it never leaves your site for that list.
6. A release that is itself past support is refused as an upgrade.
7. Removing the starter data never deletes a work item it did not make.

The agent has no way to sign. It can say who did, until when, and what to use, and it can draft an upgrade work item, or file a request that holds nothing until an administrator approves it.

## What happens after you sign

If the component has a work item, an ended exception gets one comment there saying it needs an upgrade or a new decision, written once and not every morning. It holds no words a person typed, and on a service project it is an internal note. The starter components are left out of this daily run, so the signature followed above stays quiet. If an administrator turns it on, a work item also opens by itself when something reaches its lead time: 180 days ahead for what matters most, 90 for normal, 30 for low (the starting values, in [`types.ts`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/packages/engines/support-clock/src/types.ts) in the code repository). The app creates those work items itself, so it takes only entries added or last changed by someone who may create work items there. Each team sets how much each component matters.

## What it costs to run

Support Clock is free to use, so the server counts what each site uses and stops at 500 GB seconds a month (memory used, times the seconds it runs). The app runs at 256 MB, so that is about 2,000 seconds of server work a month for one site. Atlassian gives an app 200,000 GB seconds a month free and charges $0.000025 for each one after that. So 400 sites could each use their whole limit before anything is paid, and each full site past that costs about $0.0125 a month ([`apps/support-clock/server/fairuse.ts`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/support-clock/server/fairuse.ts)). The weekly report of stored accounts that Atlassian requires still runs past the limit, at about 2 GB seconds a month for a site.

The public list is read from your site with a product name and nothing else. No component name, owner, reason or person leaves Atlassian.

## Proof for judges

The long form is in [PROOF.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/support-clock/PROOF.md) in the code repository.

- **Old runtimes are common, and the file reader is steady.** 213 of 214 saved Dockerfile lines and 837 lines of package.json, go.mod, .nvmrc, .python-version and pyproject.toml of real public projects give the same version when read again (8 lines of pyproject.toml could not be rebuilt from the saved words). This is GitHub projects, not Jira teams.
- **The answer an assistant gets.** For `FROM node:20-alpine`: "Do not start anything new on it. Dana Okafor signed for Node.js 20 on the billing service only, until 2027-03-15", then "Use 22 (long-term support, supported until 2027-04-30)". For `FROM postgres:13`: "Do not use. Support ended 2025-11-13 and nobody has signed for it. Use 15 (supported until 2027-11-11)." The release after "Use" is the smallest step up, in long-term support when the product has it.
- **Enforcement is a script the team installs, not a Jira setting.** [`check-pull-request.mjs`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/support-clock/tools/check-pull-request.mjs) in the code repository exits with 1 for a past support line nobody signed, run on the live public list. A paste-ready AGENTS.md and a GitHub Actions workflow are beside it. The gallery picture "The same answer in a pull request check" shows its output: the signed line passes, the unsigned line fails, exit code 1. It reads a copy of the register that a person exports ("Copy the register (CSV)"), so a new signature reaches the pipeline when someone exports and commits the register again.
- **An audit anchor.** NIST SP 800-53 control SA-22 lists "documented approvals (including justification) for the continued use of unsupported system components" as evidence.
- **Limits.** The agent has 9 actions and 4 skills and never writes a date (the picture [20-rovo-chat](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/support-clock/stills/20-rovo-chat.png) in the stills folder of the code repository is its answer on a real site; 24-real-site-check-a-file shows the same answer in the app). Only an administrator approves an exception, and the server checks that on every call. The register is as complete as the files your teams drop in or the pull request check reads. Everyone who can open the app sees the list, on purpose. There are no paid calls. The tests are mocks except where [TEST-RUN.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/support-clock/TEST-RUN.md) says a run was real. Fair use: 500 GB seconds a month on a site; past it the app reads and writes nothing in Jira or the public list until next month (the weekly privacy step still runs).

## Built with

Atlassian Forge, Jira Cloud, Forge Custom UI, Forge resolvers, Forge key value storage, Rovo agent, Rovo actions, Rovo skills, Model Context Protocol, Teamwork Graph API, the endoflife.date API, TypeScript, React, Vite, Vitest, Node.js, esbuild, Playwright.

## Category and bonus prizes

Category: Apps for Software Teams. Bonus prize: Best app with Atlassian MCP. It also uses a Rovo agent and the Teamwork Graph.
