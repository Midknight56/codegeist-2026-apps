# Step Out

Stops a person with a declared interest from approving, and hands the approval to someone else.

## Judging criteria at a glance

**Technological Implementation.** One press makes Jira refuse a conflicted approver even if they never press Hand over: 400 live. If the rule cannot read the declarations it lets the change through, so a fault here never stops a team's work, and the person who looks after the register sees a red "Could not read" line.

**Design.** One line, a small picture of who leaves and who steps in, and one button, where the decision is made.

**Potential Impact.** On five NHS bodies' public registers and payments, 65 firms were name matches in both lists. No team uses it yet, so there is no before and after: the proxy shows the name match runs on real lists, and the 65 are matches, not conflicts.

**Innovation/Idea.** The check runs at each approval, and the reason stays private to the person and the one who looks after the register. No comparable tool we read does both.

**Presentation.** One work item, from vendor to Jira's refusal, in a few lines.

## Try it without building

Install the published app from the link in [docs/submission/INSTALL-LINKS.md](../../docs/submission/INSTALL-LINKS.md), then follow [JUDGES.md](JUDGES.md).

## Build and test

From the root of the repository, with Node 24 or later:

```bash
npm install
npm run build -w step-out-app
npx vitest run apps/step-out packages/engines/step-out
```

## Deploy your own copy

You need the Forge CLI (`npm install -g @forge/cli`, version 16.1 or later) and a Jira site where you are an admin.

```bash
cd apps/step-out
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
* `../../packages/engines/step-out/`: the rules, with no screen and no network, and their tests.
* `test/`: the app's own tests. `manifest.yml`: the Forge manifest (modules, scopes).
* `JUDGES.md`: a short path to try it, and a full walk.
