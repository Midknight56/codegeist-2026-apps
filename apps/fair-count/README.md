# Fair Count

Compares the share each release has of a kind of ticket, so the biggest release is not blamed for everything.

## Judging criteria at a glance

**Technological Implementation.** A published rule for "above its fair share", checked against a statistics library on 44 tables and run on 43,069 real bugs. 316 tests.

**Design.** The first screen says the answer in one sentence before anything is loaded. Then one heat map with a legend, and a cell page that shows what to do next and opens one work item with one button.

**Potential Impact.** In plain words: in Flink, the count said "look at release 1.18.0", and the share said "look at 1.16.1". Opening the 8 tickets behind the share showed six of them were one problem, in how the batch shuffle uses network buffers, and six of the eight were fixed together in the next patch. The share does not predict later fixes better than the count (with releases of 20 bugs or more: 12 of 30 cases against 13, 5 tied), so a lead treats it as a place to look and decides after reading the tickets.

**Innovation/Idea.** The method is the proportional reporting ratio from drug safety signal detection (Evans, Waller and Davis, 2001): how much more often a side effect is reported for one drug than for all the others, which finds the signal a total hides. For a software team it changes "which release has the most bugs" into "which kind of bug is crowded in which release". Two parts are new here, and no chart or pivot has them: each cell's ratio drawn over time with a named "rising" rule, and a note that code refuses unless every number in it is the cell's own.

**Presentation.** The answer comes first in one sentence, the try path in JUDGES.md lists each press with the result to expect, and the proof lines follow in the order of these lines.

## Try it without building

Install the published app from the link in [docs/submission/INSTALL-LINKS.md](../../docs/submission/INSTALL-LINKS.md), then follow [JUDGES.md](JUDGES.md).

## Build and test

From the root of the repository, with Node 24 or later:

```bash
npm install
npm run build -w @cg/app-fair-count
npx vitest run apps/fair-count packages/engines/fair-count
```

## Deploy your own copy

You need the Forge CLI (`npm install -g @forge/cli`, version 16.1 or later) and a Jira site where you are an admin.

```bash
cd apps/fair-count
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
* `../../packages/engines/fair-count/`: the rules, with no screen and no network, and their tests.
* `test/`: the app's own tests. `manifest.yml`: the Forge manifest (modules, scopes).
* `JUDGES.md`: a short path to try it, and a full walk.
