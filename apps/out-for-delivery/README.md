# Out for Delivery

Wakes a Jira work item on the day the outside fix it waits for can be installed.

## Judging criteria at a glance

* **Technological Implementation:** each stop is proved by its own read, from the merge on GitHub or GitLab to the version on npm, PyPI, Go, crates.io or Maven. When 20 writes of one wake claim hit real Forge storage at once, 1 won and 19 were refused, so one fix wakes a work item once; a unit test runs 20 checks of one fix at once on a stand-in store.
* **Design:** the panel inside the work item is the main place: one stop, four dates, one verdict. With nothing tracked, the app's page has one primary button, "Track your first fix". Each card gives one verdict and one reason. An administrator adds the field to a project from the work item in one click.
* **Potential Impact:** on 17 public Jira sites, 31 of the 670 waiting work items we read saw their fix become installable while they were open; 11 of those 31 still had no comment, a median 32.4 days later.
* **Innovation/Idea:** the one thing no other tool here does: when a fix is merged on a line with no release and ships only as a copy on an older line, it finds that copy and wakes the work item with the version to install. It also sees a merged fix that no release holds. No tool in the table below sees either. Searched by hand in the Atlassian Marketplace on 10 Dec 2026 (the first page for five phrases, not a full survey), no app's name or summary says it follows a fix in another project to a release (`docs/submission/out-for-delivery/records/marketplace-hand-search-2026-12-10.md`).
* **Presentation:** the problem, who it is for and a live wake come first, then how to try it. Every number has its file in the Evidence table.

## Try it without building

Install the published app from the link in [docs/submission/INSTALL-LINKS.md](../../docs/submission/INSTALL-LINKS.md), then follow [JUDGES.md](JUDGES.md).

## Build and test

From the root of the repository, with Node 24 or later:

```bash
npm install
npm run build -w @cg/app-out-for-delivery
npx vitest run apps/out-for-delivery packages/engines/out-for-delivery
```

## Deploy your own copy

You need the Forge CLI (`npm install -g @forge/cli`, version 16.1 or later) and a Jira site where you are an admin.

```bash
cd apps/out-for-delivery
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
* `../../packages/engines/out-for-delivery/`: the rules, with no screen and no network, and their tests.
* `test/`: the app's own tests. `manifest.yml`: the Forge manifest (modules, scopes).
* `JUDGES.md`: a short path to try it, and a full walk.
