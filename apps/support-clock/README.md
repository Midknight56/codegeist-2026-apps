# Support Clock

A register of software past its support date, where someone must sign for each exception.

## Judging criteria at a glance

**Technological Implementation.** A date reader that uses the end date and never the "maintained" flag, file readers, a server check that only an administrator signs, and an answer an assistant can read. A pull request check that fails on a past support line nobody signed. 425 tests.

**Design.** A board of seven lanes, one button to start, and a red card that closes three ways: upgraded, retired, or signed for. The starter day is on screen: the board counts from 15 December 2026, the day the starter data was made for, and the Today button counts from today.

**Potential Impact.** Of 260 popular projects that name what they run, 61 name a version past its end of support, each line linked to its commit. It measures open source projects on GitHub, not Jira teams, and we have no Jira side figure.

**Innovation/Idea.** The signature travels to the coding assistant and to the pull request check, so the next runtime choice sees a name or "Do not use". The nearest tools are Snyk's ignores with an expiry date, Dependency-Track policy suppression, Port scorecards, and risk registers in governance, risk and compliance tools: each records that a risk was accepted, for a person to read. None of them hands the name and the end date to the coding assistant before it writes the file, and none fails a pull request on a runtime past support that nobody signed for. Both are what Support Clock adds.

**Presentation.** One moment carries it: a runtime about to be written into a file. The first picture shows it, and the try path in JUDGES.md is short and lists each press with the result to expect.

## Try it without building

Install the published app from the link in [docs/submission/INSTALL-LINKS.md](../../docs/submission/INSTALL-LINKS.md), then follow [JUDGES.md](JUDGES.md).

## Build and test

From the root of the repository, with Node 24 or later:

```bash
npm install
npm run build -w @cg/app-support-clock
npx vitest run apps/support-clock packages/engines/support-clock
```

## Deploy your own copy

You need the Forge CLI (`npm install -g @forge/cli`, version 16.1 or later) and a Jira site where you are an admin.

```bash
cd apps/support-clock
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
* `../../packages/engines/support-clock/`: the rules, with no screen and no network, and their tests.
* `test/`: the app's own tests. `manifest.yml`: the Forge manifest (modules, scopes).
* `JUDGES.md`: a short path to try it, and a full walk.
