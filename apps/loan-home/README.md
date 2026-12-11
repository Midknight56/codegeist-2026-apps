# Loan Home

Tracks the marks on museum loan objects, so a loan comes home with every mark accounted for.

## Judging criteria at a glance

**Technological Implementation.** Plain rules code that the server holds, so no screen can skip a gate, and only a Jira admin can open a closed loan again, with a reason; an agent summary that moves damage or claims none is refused. On a real site a loan was refused, then closed and locked once its follow up work item was done ([`TEST-RUN.md`](../../docs/submission/loan-home/TEST-RUN.md)).

**Design.** One thing to do next on every screen, and two pictures side by side with a slider.

**Potential Impact.** Indemnity guidance names dated condition reports as the key to any claim, and in the Boccioni case below a court found no condition report from departure or arrival. The user is a registrar whose parent body gives them Jira; the paper condition sheet and the loan folder are what it replaces.

**Innovation/Idea.** When nobody looked between two points, the app says so: it names every stretch the mark could belong to and does not pick one. When somebody did look, it names the stretch, who looked and when. Articheck documents transit checks and a history "showing what is new and what has always been present"; Gallery Systems documents condition reports with marked damage on images. The pages we read do not say either one works out between which two checks a mark appeared, or says when no check was made ([`REAL-DATA.md`](../../docs/submission/loan-home/REAL-DATA.md); we tested neither product).

**Presentation.** In six steps a registrar sees whether any lent object came home changed, on which stretch it changed, and why the loan cannot close yet. The loan file is the record a claim or a borrower will ask for.

## Try it without building

Install the published app from the link in [docs/submission/INSTALL-LINKS.md](../../docs/submission/INSTALL-LINKS.md), then follow [JUDGES.md](JUDGES.md).

## Build and test

From the root of the repository, with Node 24 or later:

```bash
npm install
npm run build -w @cg/app-loan-home
npx vitest run apps/loan-home packages/engines/loan-home
```

A walk through the screens in Chrome, on saved data with no Jira site: `npm run e2e:judges -w @cg/app-loan-home`.

## Deploy your own copy

You need the Forge CLI (`npm install -g @forge/cli`, version 16.1 or later) and a Jira site where you are an admin.

```bash
cd apps/loan-home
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
* `../../packages/engines/loan-home/`: the rules, with no screen and no network, and their tests.
* `test/`: the app's own tests. `manifest.yml`: the Forge manifest (modules, scopes).
* `JUDGES.md`: a short path to try it, and a full walk.
