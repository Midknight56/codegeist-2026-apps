# Cold Verdict

Reads temperature logger files and says release, hold or reject for a medicine lot, by seven written rules.

## Judging criteria at a glance

**Technological Implementation.** Plain code reads the logger files, adds the hours of a lot and decides by 7 rules in order, and a note from an agent that disagrees with the code is refused.

**Design.** One press shows the held record and the rule that held it. A record screen has one main button, such as "Decide this hold"; copy, correct and remove sit under "More".

**Potential Impact.** Health Canada's guide for moving drugs says "Excursions or damaged shipments must be investigated" and that decisions to accept or reject the stock "must be based on evidence" (GUI-0069, section 5.4). Cold Verdict puts the lot's earlier trips and its label's rules into that evidence.

**Innovation/Idea.** A label's handling rule (one time out only, not back in the fridge, days from first removal) is carried over every record of a lot, so a lot its hours would release is held; adding hours alone is done elsewhere. A note an agent writes is refused when a number or the verdict word differs from the result (a pattern check, so a loose paraphrase can pass).

**Presentation.** It is for the quality or logistics lead who must release or hold a medicine lot that got warm. To try it, install it on a Jira site you administer and press "Load lot L-2291": the held record and its rule are the first thing on the screen.

## Try it without building

Install the published app from the link in [docs/submission/INSTALL-LINKS.md](../../docs/submission/INSTALL-LINKS.md), then follow [JUDGES.md](JUDGES.md).

## Build and test

From the root of the repository, with Node 24 or later:

```bash
npm install
npm run build -w @cg/app-cold-verdict
npx vitest run apps/cold-verdict packages/engines/cold-verdict
```

A walk through the screens in Chrome, on saved data with no Jira site: `npm run e2e:judges -w @cg/app-cold-verdict`.

## Deploy your own copy

You need the Forge CLI (`npm install -g @forge/cli`, version 16.1 or later) and a Jira site where you are an admin.

```bash
cd apps/cold-verdict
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
* `../../packages/engines/cold-verdict/`: the rules, with no screen and no network, and their tests.
* `test/`: the app's own tests. `manifest.yml`: the Forge manifest (modules, scopes).
* `JUDGES.md`: a short path to try it, and a full walk.
