# In Good Order

Checks each document a customer sends to a service request, says which cannot be used and why, and asks once for what is missing.

## Judging criteria at a glance

**Technological Implementation.** A blank page or a locked file is found when it arrives: 23 of 484 real public PDFs were refused for a blank page.

**Design.** One card for each document with its first page, a tick or a cross and one reason, and a clear state for the customer, the agent, the admin, an empty site, an override and all green.

**Potential Impact.** No document desk uses it yet, so there is no before and after. A proxy: on MongoDB's public Jira, a wait for what was asked took a median 2.3 days.

**Innovation/Idea.** A fact checked assistant message, not an attachment checklist: 0 of 61 reassuring sentences got through (a later set of 40 let 1 through before a fix).

**Presentation.** One line says it: "6 documents needed. 3 pass. Page 2 is blank. One file is locked. One photo is too blurred."

## Try it without building

Install the published app from the link in [docs/submission/INSTALL-LINKS.md](../../docs/submission/INSTALL-LINKS.md), then follow [JUDGES.md](JUDGES.md).

## Build and test

From the root of the repository, with Node 24 or later:

```bash
npm install
npm run build -w in-good-order-app
npx vitest run apps/in-good-order packages/engines/in-good-order
```

## Deploy your own copy

You need the Forge CLI (`npm install -g @forge/cli`, version 16.1 or later) and a Jira site where you are an admin.

```bash
cd apps/in-good-order
forge login
forge register
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product jira
```

`forge register` gives the copy an app id of your own, so it does not clash with the published app.

## What is where

* `src/`: the server functions (Forge resolvers, Rovo actions, web triggers).
* `static/ui/src/`: the screens (React).
* `skills/`: what the Rovo agent is told for each of its skills.
* `../../packages/engines/in-good-order/`: the rules, with no screen and no network, and their tests.
* `test/`: the app's own tests. `manifest.yml`: the Forge manifest (modules, scopes).
* `JUDGES.md`: a short path to try it, and a full walk.
