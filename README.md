# Codegeist 2026 entries

Twelve Forge apps for Jira (My Year also for Confluence), each with a Rovo agent. Each app has its own README with its judging criteria, its build and test commands, and how to deploy your own copy.

| App | What it does |
| --- | --- |
| [Before Install](apps/before-install/README.md) | Shows a reviewer only what changed in a package update, and ties the yes to that exact version. |
| [Between Queues](apps/between-queues/README.md) | Finds the tickets that no team queue takes, and tests a repaired queue rule on the same tickets before it is saved. |
| [Cold Verdict](apps/cold-verdict/README.md) | Reads temperature logger files and says release, hold or reject for a medicine lot, by seven written rules. |
| [Fair Count](apps/fair-count/README.md) | Compares the share each release has of a kind of ticket, so the biggest release is not blamed for everything. |
| [First Pass](apps/first-pass/README.md) | Checks a mobile build against the store rules before Submit, and keeps the answers on the store forms true. |
| [In Good Order](apps/in-good-order/README.md) | Checks each document a customer sends to a service request, says which cannot be used and why, and asks once for what is missing. |
| [Loan Home](apps/loan-home/README.md) | Tracks the marks on museum loan objects, so a loan comes home with every mark accounted for. |
| [Made By](apps/made-by/README.md) | Keeps one record of how a game was made: where each asset came from, and who belongs in the credits. |
| [My Year](apps/my-year/README.md) | Counts your own finished work in Jira, and checks each line of a review draft against it. |
| [Out for Delivery](apps/out-for-delivery/README.md) | Wakes a Jira work item on the day the outside fix it waits for can be installed. |
| [Step Out](apps/step-out/README.md) | Stops a person with a declared interest from approving, and hands the approval to someone else. |
| [Support Clock](apps/support-clock/README.md) | A register of software past its support date, where someone must sign for each exception. |

## Install and test

You need Node 24 or later (the root `package.json` says `"node": ">=24"`). From the root of the repository:

```bash
npm install
npx vitest run
```

`npm install` sets up every app and package at once (npm workspaces). `npx vitest run` runs every test of every app. To run one app's tests, name its two folders, for example `npx vitest run apps/cold-verdict packages/engines/cold-verdict`.

A few checks read working files that are not in this copy of the repository; they show as skipped, each with the name of the file it needs.

## Deploy

Each app deploys on its own with the Forge CLI (`npm install -g @forge/cli`, version 16.1 or later). For example, for Cold Verdict:

```bash
cd apps/cold-verdict
forge login
forge register
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product jira
```

`forge register` gives your copy its own app id. The steps for each app are in its README, under "Deploy your own copy". To try an app without building it, install the published app from the link in [docs/submission/INSTALL-LINKS.md](docs/submission/INSTALL-LINKS.md).

## Layout

* `apps/<app>/`: one Forge app: `manifest.yml`, server functions (`server/` or `src/`), screens (`static/*/src/`), Rovo skills (`skills/`), its own tests (`test/`) and `JUDGES.md`.
* `packages/engines/<app>/`: the rules of each app, with no screen and no network, and their tests.
* `packages/kit/`: small shared helpers.
* `docs/submission/<app>/`: the write up, help page, privacy page, pictures, test runs and the records of live runs.
* `docs/evidence/`: scripts and data behind the numbers in the write ups.
* `tools/`: build, check and deploy scripts. The shell scripts read machine paths from environment variables (see `tools/env.sh`).
