# Before Install

Shows a reviewer only what changed in a package update, and ties the yes to that exact version.

## Judging criteria at a glance

**Technological Implementation.** Our own archive reader, 16 rules, a line by line diff of two versions, and a check the build runs with no account. 486 tests, and a whole loop run on a real update. A rule counts as one check with one entry that explains it, so a search for rule ids in the code finds each twice.

**Design.** A check reads like a code review: new lines first, each with its file and line. A refusal and an approval both need a reason ("Not saved. Every finding needs a reason."), and the first screen names who it is for and shows a worked result before anything is loaded.

**Potential Impact.** It shows a reviewer only what is new, and ties the yes to the exact bytes. On 772 real updates of the 100 most downloaded npm packages, 1,857 findings in whole packages come down to 210 new ones, and 655 updates had nothing new to read.

**Innovation/Idea.** One record joins the review to the build: a reason in Jira becomes the line npm reads, and a workflow rule in Jira refuses a move until the record is an approval for that package and version. Socket's pull request alerts flag what is in a package, but keep no reason on the work item and refuse no Jira move. npm's approve-scripts writes the allowScripts line, but keeps no reason and does not pin the registry hash. Snyk's ignores keep a reason and an end date, but do not pin the registry hash or refuse a Jira transition. Before Install does all three.

**Presentation.** This page opens in plain words with one example, gives a try path with the result to expect, and shows the whole chain in one picture.

## Try it without building

Install the published app from the link in [docs/submission/INSTALL-LINKS.md](../../docs/submission/INSTALL-LINKS.md), then follow [JUDGES.md](JUDGES.md).

## Build and test

From the root of the repository, with Node 24 or later:

```bash
npm install
npm run build -w @cg/app-before-install
npx vitest run apps/before-install packages/engines/before-install
```

## Deploy your own copy

You need the Forge CLI (`npm install -g @forge/cli`, version 16.1 or later) and a Jira site where you are an admin.

```bash
cd apps/before-install
forge login
forge register
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product jira
```

`forge register` gives the copy an app id of your own, so it does not clash with the published app.

## What is where

* `server/`: the server functions (Forge resolvers, Rovo actions, web triggers).
* `src/`: the server functions (Forge resolvers, Rovo actions, web triggers).
* `static/desk/src/`: the screens (React).
* `skills/`: what the Rovo agent is told for each of its skills.
* `../../packages/engines/before-install/`: the rules, with no screen and no network, and their tests.
* `test/`: the app's own tests. `manifest.yml`: the Forge manifest (modules, scopes).
* `JUDGES.md`: a short path to try it, and a full walk.
