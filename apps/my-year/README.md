# My Year

Counts your own finished work in Jira, and checks each line of a review draft against it.

## Judging criteria at a glance

**Technological Implementation.** A sentence checker backs only what the ledger shows: 79 of 152 real sentences were backed, and 1 of them is word for word (the other 78 match the item and the numbers).

**Design.** One year ring, then Draft, Forgotten work and Export, one main button at a time, and the work each sentence cites under it.

**Potential Impact.** No team uses it yet, so there is no before and after. Proxy: on 30 real days in 15 public Apache trackers, a 7 day draft misses a median 4 of 5 of the largest items.

**Innovation/Idea.** The proof gate comes before the writing: only the person can mark a claim "(my words)", and the assistant cannot.

**Presentation.** One refusal, "I led the contract renewal [PG-999]" answered "PG-999 is not in your ledger", shows what the app is for.

## Try it without building

Install the published app from the link in [docs/submission/INSTALL-LINKS.md](../../docs/submission/INSTALL-LINKS.md), then follow [JUDGES.md](JUDGES.md).

## Build and test

From the root of the repository, with Node 24 or later:

```bash
npm install
npm run build -w my-year-app
npx vitest run apps/my-year packages/engines/my-year
```

## Deploy your own copy

You need the Forge CLI (`npm install -g @forge/cli`, version 16.1 or later) and a Jira site where you are an admin.

```bash
cd apps/my-year
forge login
forge register
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product jira    # and again with --product confluence for pages (optional)
```

`forge register` gives the copy an app id of your own, so it does not clash with the published app.

## What is where

* `src/`: the server functions (Forge resolvers, Rovo actions, web triggers).
* `static/ui/src/`: the screens (React).
* `skills/`: what the Rovo agent is told for each of its skills.
* `../../packages/engines/my-year/`: the rules, with no screen and no network, and their tests.
* `test/`: the app's own tests. `manifest.yml`: the Forge manifest (modules, scopes).
* `JUDGES.md`: a short path to try it, and a full walk.
