# Made By

Keeps one record of how a game was made: where each asset came from, and who belongs in the credits.

## Judging criteria at a glance

**Technological Implementation.** Plain code decides the roll, the gate and every refusal; a rewritten statement is refused when one count or kind differs from the record. Seen on a real Jira site on 9 December 2026: the build step answers HTTP 409 on STOP and 200 on CLEAR, and the workflow validator keeps a work item from moving and the app refused a "no AI" line the agent tried to save ([`LIVE-RUN.txt`](../../docs/submission/made-by/LIVE-RUN.txt)).

**Design.** One stamp with its reasons, and each reason has a button to the screen that fixes it.

**Potential Impact.** No studio uses Made By yet, so there is no before and after. In the IGDA Game Crediting Guide 10.1 (March 2023), 299 of 582 surveyed game developers (51.3%) said they never, seldom or only sometimes receive official credit. For AI disclosure, 7,818 Steam games declared AI use by July 2025 (Totally Human Media, reported by Tom's Hardware). The first user is the producer of a small studio that keeps its work in Jira.

**Innovation/Idea.** Made By holds the build's file list, the origin of each file and the people found in the work items in one gate, before you send anything, and refuses a statement whose counts differ from that record. Steam's own review compares your answers with your build after you send them. On the pages we read, we found no tool that does the join.

**Presentation.** A producer signs three lists before a game ships: who made it, what was made with AI, and who must be credited. Made By checks the three against the build on one screen and says STOP, with reasons, before a store or an award body finds the gap.

## Try it without building

Install the published app from the link in [docs/submission/INSTALL-LINKS.md](../../docs/submission/INSTALL-LINKS.md), then follow [JUDGES.md](JUDGES.md).

## Build and test

From the root of the repository, with Node 24 or later:

```bash
npm install
npm run build -w @cg/app-made-by
npx vitest run apps/made-by packages/engines/made-by
```

A walk through the screens in Chrome, on saved data with no Jira site: `npm run e2e:judges -w @cg/app-made-by`.

## Deploy your own copy

You need the Forge CLI (`npm install -g @forge/cli`, version 16.1 or later) and a Jira site where you are an admin.

```bash
cd apps/made-by
forge login
forge register
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product jira
```

`forge register` gives the copy an app id of your own, so it does not clash with the published app.

## What is where

* `server/`: the server functions (Forge resolvers, Rovo actions, web triggers).
* `src/`: the server functions (Forge resolvers, Rovo actions, web triggers).
* `static/ui/src/`: the screens (React).
* `skills/`: what the Rovo agent is told for each of its skills.
* `../../packages/engines/made-by/`: the rules, with no screen and no network, and their tests.
* `test/`: the app's own tests. `manifest.yml`: the Forge manifest (modules, scopes).
* `JUDGES.md`: a short path to try it, and a full walk.
