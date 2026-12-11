A package you install can run a small program on your computer the moment it installs, and its change log only says "fixes". Before Install shows a reviewer only what changed since the last version, and keeps the reviewer's reason on a Jira work item as the record that lets that exact version in. It runs inside Jira on Atlassian Forge, for the tech lead who is asked to approve a dependency update. Why it matters: a hijacked package reaches every project that updates to it, and the usual review is a change log that says "fixes".

Try it: install, press "Create a starter project and load it", refuse the garden-utils request with a reason, approve garden-seed-index, then read the line under "Approved". A short path and a full walk are in [JUDGES.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/before-install/JUDGES.md).

**What the site needs:** Jira Cloud, and an organization admin to install (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"). The agent and outside tools need Rovo on (Atlassian: "you must have Rovo activated"), and an admin turns outside tools on under Connected apps. No screen or workflow rule calls Rovo.

The first picture of the gallery shows the whole chain: the reason in Jira, the line for npm, and a build that fails on a version nobody approved.

## Judging criteria at a glance

**Technological Implementation.** Our own archive reader, 16 rules, a line by line diff of two versions, and a check the build runs with no account. 486 tests, and a whole loop run on a real update. A rule counts as one check with one entry that explains it, so a search for rule ids in the code finds each twice.

**Design.** A check reads like a code review: new lines first, each with its file and line. A refusal and an approval both need a reason ("Not saved. Every finding needs a reason."), and the first screen names who it is for and shows a worked result before anything is loaded.

**Potential Impact.** It shows a reviewer only what is new, and ties the yes to the exact bytes. On 772 real updates of the 100 most downloaded npm packages, 1,857 findings in whole packages come down to 210 new ones, and 655 updates had nothing new to read.

**Innovation/Idea.** One record joins the review to the build: a reason in Jira becomes the line npm reads, and a workflow rule in Jira refuses a move until the record is an approval for that package and version. Socket's pull request alerts flag what is in a package, but keep no reason on the work item and refuse no Jira move. npm's approve-scripts writes the allowScripts line, but keeps no reason and does not pin the registry hash. Snyk's ignores keep a reason and an end date, but do not pin the registry hash or refuse a Jira transition. Before Install does all three.

**Presentation.** This page opens in plain words with one example, gives a try path with the result to expect, and shows the whole chain in one picture.

## How a package update gets a yes

1. A request is a Jira work item for one package version. The check reads the package from the public registry, compares it line by line with the version before, and marks what is new.
2. The reviewer reads only the new lines first, each with its file and line, and the findings that run at install. Each finding opens with why its rule exists.
3. Approving needs a reason for every finding. Refusing needs a reason too. The record names the person, the date, the reasons and the fingerprint of the exact bytes, and sits on the work item.
4. The "Approved" tab gives the line npm reads to allow that exact version, and a short script for the build that fails on anything not approved. The same version with other bytes needs a new approval.
5. Inside Jira, a workflow rule keeps the request from moving on until Before Install itself holds an approval for that package and version.

## Who uses it, and when

A tech lead is asked for a yes on a dependency update, usually in a hurry. They open the request work item, read the few new lines instead of the whole package, and write why it is fine or why it is not. Later, whoever runs the build gets a failure with the exact version and why it was stopped ("was refused", or "runs a script at install and has no approval"), instead of finding out after the install. Both the reason and the failure point at the same work item, so the history is in Jira.

## One real update, from request to refused move

The whole path ran on a live Jira site on 9 December 2026, on yargs, a package that reads what is typed on a command line ([records/approve-button-run-2026-12-09.txt](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/before-install/records/approve-button-run-2026-12-09.txt)).

1. Two requests were opened as work items: BIVAL-1 "Approve yargs 18.0.0" and BIVAL-2 "Approve yargs 18.1.0". The workflow rule sat on their move to Done.
2. For 18.0.0 the check found three things that a person must answer. Two were new since 17.7.3: another account published this version than the one before it, and a browser file now imports code from a public file host. The third, a web address in a help message, was there before ([TEST-RUN.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/before-install/TEST-RUN.md), "Two real updates").
3. A person gave one reason for each and pressed "Approve 18.0.0". Two of the reasons as they were written: "A link to the yargs docs in a help message, not a network call" and "Browser build only; our command line tool runs in Node and never loads this file" ([stills/22](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/before-install/stills/22-approved-on-the-dev-site.png)). The record on the work item then held the state, the fingerprint of the bytes and all three reasons.
4. Jira let BIVAL-1 move to Done and answered 204.
5. Jira stopped BIVAL-2, which nobody had approved. It answered 400, said the version is not approved, and the work item stayed in Backlog.
6. When 18.1.0 was opened in the app, the two reasons for lines that had not changed were already filled in from 18.0.0, to be read again, and one line was left to answer ([stills/23](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/before-install/stills/23-next-version-carries-unchanged-reasons.png)).

The same engine also ran the loop on a package with a script at install. esbuild 0.25.12 was approved with its reasons, the line for package.json was written, and the build script then failed on a lock file that still held 0.25.11: "esbuild 0.25.11: runs a script at install and has no approval" ([TEST-RUN.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/before-install/TEST-RUN.md), "The whole loop").

## What the check looks for

There are 16 rules. 13 of them ask for a reason. 3 only inform: what the install script reaches, other known flaws, and files added or removed ([packages/engines/before-install/src/analyse.ts](https://github.com/Midknight56/codegeist-2026-apps/blob/main/packages/engines/before-install/src/analyse.ts)).

* **Runs by itself.** A script that runs at install, and every file that script loads.
* **Takes secrets.** Reading the whole environment, names such as TOKEN or PASSWORD, and private files such as .npmrc or .ssh.
* **Reaches out or builds code.** An outside host, running commands or building code from text, hidden code such as one very long line or invisible characters, and a compiled program that cannot be read.
* **Changes around the code.** New dependencies, a dependency fetched from a web address, and a different publisher.
* **Known bad.** A listing as malicious, and text inside a package that tries to talk the reviewer out of a block. That text is kept as evidence and never followed.

Each finding opens with why its rule exists and where that comes from. The reader stops at 20 MB packed, 100 MB unpacked or 5,000 files, and a file that does not match the fingerprint the registry publishes is not read at all ([src/tar.ts](https://github.com/Midknight56/codegeist-2026-apps/blob/main/packages/engines/before-install/src/tar.ts) and [src/registry.ts](https://github.com/Midknight56/codegeist-2026-apps/blob/main/packages/engines/before-install/src/registry.ts)).

## What it refuses to do, and why

A review tool is only worth what it will not let through.

* **It never runs a package.** Files are read as text in memory, so reading a bad package cannot start it.
* **It takes no half approval.** When a reason is missing, the answer names the rule, the file and the line that still need one.
* **It will not approve a listed release.** A version on the public list of malicious packages cannot be approved by anyone, whatever reasons are typed.
* **It will not approve what it cannot pin or cannot show.** A version with no fingerprint is refused, because the yes could not be tied to bytes. A package with so many findings that the list had to be cut is refused too: nobody can give a reason for a line they did not see.
* **A yes does not travel.** The same version number with other bytes answers that it "was approved with other bytes", and needs a new approval.
* **The newest decision wins.** A refusal ends an earlier approval of that version. The old entry stays in the history.
* **The Rovo assistant cannot decide.** It can attach a plain explanation to a finding. The save is turned down if the text says "safe", "approve" or "harmless", or names a file or a line that is not in the finding. It changes no verdict.
* **It will not spend without a limit.** Each person gets 40 checks a day through the assistant ([apps/before-install/server/index.ts](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/before-install/server/index.ts)).

## Proof for judges

The long form is in [PROOF.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/before-install/PROOF.md), [REAL-DATA.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/before-install/REAL-DATA.md) and [VALIDATOR-LIVE.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/before-install/VALIDATOR-LIVE.md) in the code repository.

- **Jira itself refuses.** On a live Jira site a work item with no approval could not move to Done: Jira answered 400 with "This package version is not approved in Before Install. Open the request there and approve it first." The rule is a function of the app that reads the app's own record, so a value written on the work item by hand does not pass: on 10 December 2026 such a faked value got the same 400, and after Approve was pressed in the app the same move answered 204 ([VALIDATOR-LIVE.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/before-install/VALIDATOR-LIVE.md)).
- **A real listed incident, and why only one.** The public list names fsevents 1.2.10 (MAL-2023-462): it downloaded binary programs from a cloud address that had expired. The engine puts the list entry, the install script and the lines that start a program in front of a reviewer, and for the fix, 1.2.11, shows the install script replaced by a local build. Of 22 listed releases we tried, 21 were removed from the registry (404), so no rule can read them.
- **The scale, in numbers.** 505 widely used npm packages have had a release on the public list of malicious packages, 326 of them first listed in 2026 ([REAL-DATA.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/before-install/REAL-DATA.md)).
- **The reviewer reads less, but this set is not a catch.** On 772 real updates, 16 are of packages with an install script (esbuild and pnpm) and none changed what runs at install. 98 of 100 new findings were true when read against their line by the app's developers, not by an outside reviewer.
- **Which tools read the lines.** npm keeps `allowScripts` in package.json and its page says it is advisory in the current release. pnpm keeps `allowBuilds` in pnpm-workspace.yaml and its page says it replaced onlyBuiltDependencies in v11. Neither page names the version in which the setting began (https://docs.npmjs.com/cli/v11/commands/npm-approve-scripts and https://pnpm.io/settings/build).
- **Limits.** Rules are patterns: "nothing found" never means safe. The Rovo agent has 5 actions and 3 skills (the picture [20-rovo-chat](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/before-install/stills/20-rovo-chat.png) in the stills folder of the code repository). Only the npm registry is read. The Lockfile tab and the build script both read package-lock.json, pnpm-lock.yaml and yarn.lock. A package-lock.json says which packages run a script at install. The lock files of pnpm 9 and later and of yarn do not, so for those the build script checks refused versions and changed bytes only, and says so. Approving needs a Jira administrator or, when one has switched it on, administrators of the request project. The admin page and a Bitbucket merge check are not built. No paid call is made. 486 tests pass, most of them mocks; [TEST-RUN.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/before-install/TEST-RUN.md) says which runs were real.

## What we got wrong, and fixed

We ran the rules on real packages and read the results by hand. These faults came out of that, and each now has a test.

* **Lines that cannot run.** 32 of the first 100 new findings that we drew named a comment, a type file or something else that never runs. A JavaScript parser now decides what is code, so a package cannot hide a line by dressing it as a comment. With this and the other fixes from the same reading, findings in whole packages went from 7,661 to 1,857 ([REAL-DATA.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/before-install/REAL-DATA.md), section 4).
* **A list entry that only says it in the title.** We read all 47 advisories that carry no tag and call a package malicious only in their title. 41 of them would have been let through before. None are now ([REAL-DATA.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/before-install/REAL-DATA.md), section 2).
* **Hijacks under another tag.** Six well known hijacked releases were listed only as embedded malicious code, not as a malicious package. Both count now.
* **A workflow rule that checked too little.** Earlier builds asked for a value stored on the work item, which anyone who may edit the work item can write. The rule now asks the app's own record for an approval, with a fingerprint, for the same package and version the work item names ([VALIDATOR-LIVE.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/before-install/VALIDATOR-LIVE.md)).
* **A build that passed what it could not see.** The lock files of pnpm 9 and later record no install scripts, yet the build script answered that all of them were approved. It now says that it could not check them ([packages/engines/before-install/test/build-guard-lockfiles.test.ts](https://github.com/Midknight56/codegeist-2026-apps/blob/main/packages/engines/before-install/test/build-guard-lockfiles.test.ts)).

## What it costs to run

The app is free, so the sum has to close. Atlassian gives each Forge app 200,000 GB seconds of server time a month, all sites together, and charges $0.000025 for each one after that (Forge pricing page, as written in [apps/before-install/server/fairuse.ts](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/before-install/server/fairuse.ts)).

| What | The sum |
| --- | --- |
| One site's monthly cap | 500 GB seconds and 200 checks |
| Sites that can use their whole cap at no cost to us | 200,000 / 500 = 400 |
| Cost of each full site after that | 500 x $0.000025 = $0.0125 a month |
| Checks still run past the cap, so that an open request can be decided | 20, about 20 GB seconds more |

The Jira workflow rule is a small function of the app. It reads the app's own stored approvals and the work item's title, so it also answers when a site has used its month, and its short run is counted. Past the cap you can still approve or refuse a version that has a check. One with no check cannot be decided until it is checked, and a version with an open request can still be checked 20 times a month.

## Built with

Atlassian Forge, Jira Cloud, Forge Custom UI, Forge resolvers, Forge key value storage, Forge scheduled triggers, Rovo agent, Rovo actions, Rovo skills, Model Context Protocol, Teamwork Graph API, the npm registry API, the OSV API, TypeScript, React, Vite, Vitest, Node.js, esbuild, Playwright.

## Category and bonus prizes

Apps for Software Teams. Bonus prize: Best app with Atlassian MCP.

It also uses a Rovo agent with actions and skills, and the Teamwork Graph to read the pull requests linked to a request.
