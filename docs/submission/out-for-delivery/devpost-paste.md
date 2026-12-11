**Out for Delivery wakes your Jira work item on the day the outside fix it waits for can be installed.**

Software teams often wait on a fix in someone else's open source project, and they track that wait in a Jira work item. When the fix ships, the work item gets no comment. On 17 public Jira sites, 31 of the 670 waiting work items we read saw their fix become installable while they were open, and 11 of those 31 still had no comment. Such a wait is common across many teams but rare for any one team: 24 of the 170 projects we read had one in 3 years, so nobody watches for its end. In one example, a team kept its own patch 40 days after the fix it waited for was on PyPI.

Out for Delivery follows the fix a work item waits on through four stops: reported, fixed, in a release, and on the registry (npm, PyPI and the like, where you install it). On the day the fix can be installed, it wakes the work item: it comments with the dates and the install line, sets the "Upstream fix" field and takes the flag off. It is for software teams on Jira whose work waits on a fix in an open source project, or on a security advisory.

## Try it in 2 minutes

1. Install the app. The install link is in the Devpost "Try it out" field. Open any work item you can edit.
2. In its description, write `Blocked by https://github.com/pydantic/pydantic/issues/13993` and save.
3. Reload it after a few seconds. The app's comment says the fix can be installed now, lists each stop with its date, and gives `pip install pydantic==2.14.2`.

Or open Out for Delivery from the Apps menu and press "Track your first fix". An administrator can also open "For Jira administrators" and press "Create a starter project".

**What the site needs:** a Jira Cloud site admin to install. The agent and outside tools need Rovo on (Atlassian: "you must have Rovo activated"), and an admin turns outside tools on under Connected apps. No screen, field or gadget calls Rovo.

A live wake in Jira, on the app's production install: the pydantic fix reached PyPI, and the app woke the waiting starter work item with every date and the install command.

## Judging criteria at a glance

* **Technological Implementation:** each stop is proved by its own read, from the merge on GitHub or GitLab to the version on npm, PyPI, Go, crates.io or Maven. When 20 writes of one wake claim hit real Forge storage at once, 1 won and 19 were refused, so one fix wakes a work item once; a unit test runs 20 checks of one fix at once on a stand-in store.
* **Design:** the panel inside the work item is the main place: one stop, four dates, one verdict. With nothing tracked, the app's page has one primary button, "Track your first fix". Each card gives one verdict and one reason. An administrator adds the field to a project from the work item in one click.
* **Potential Impact:** on 17 public Jira sites, 31 of the 670 waiting work items we read saw their fix become installable while they were open; 11 of those 31 still had no comment, a median 32.4 days later.
* **Innovation/Idea:** the one thing no other tool here does: when a fix is merged on a line with no release and ships only as a copy on an older line, it finds that copy and wakes the work item with the version to install. It also sees a merged fix that no release holds. No tool in the table below sees either. Searched by hand in the Atlassian Marketplace on 10 Dec 2026 (the first page for five phrases, not a full survey), no app's name or summary says it follows a fix in another project to a release ([`records/marketplace-hand-search-2026-12-10.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/marketplace-hand-search-2026-12-10.md)).
* **Presentation:** the problem, who it is for and a live wake come first, then how to try it. Every number has its file in the Evidence table.

## Technological Implementation

A resolver follows a fix to the merged change, to the first full release whose tag holds that commit (or whose notes name it), and to a registry package whose metadata links back to the project. A queue reads each fix once for every work item that waits on it. One fix wakes a work item once, by one atomic write.

Rovo chat on the production install, 9 Dec 2026: asked where the pydantic fix is, the app's agent gave the four dates and the install line from the app's own read.

## Design

The main place is the panel inside the work item: the stop, the four dates and one verdict, where the team already works. Nobody has to open the app's page. Each card opens with "Advice from this project's history:", then one verdict and one reason; the odds are behind "Why". It is advice, not a promise. The "Upstream fix" field holds the same stop as text on the work item, so the Jira search `"Upstream fix" = "On the registry"` finds every work item whose fix can be installed.

A wrong issue number gets "Not found" and asks you to check the number; a link that is not public gets "Only public links can be tracked". Either way it is one plain line, and nothing is stored. When a read fails, the card keeps the last good read and says what failed and when that read was made.

With nothing tracked, the app's page opens on "Start here": write "Blocked by" and a public link in any work item, or press the one primary button, "Track your first fix". The administrator tools sit folded under "For Jira administrators".

When a project's screens lack the field, an administrator sees "Add to N screens" in the work item's panel and adds it in one click. On a busy site the dashboard gadget keeps 13 fixes in three parts: arrived this week, ready to install, still waiting (still 20 is one card of it, from 13 saved real reads). It fits a 300 pixel column (still 21).

## Potential Impact

On 17 public Jira sites, 31 of the 670 waiting work items we read saw their fix become installable while they were open. Scaled to every such work item there, that is about 72, and it is a floor, because the search needs the word "upstream". 11 of those 31 still had no comment, a median 32.4 days after the fix shipped. For one team it is rare: 24 of the 170 projects we read had such a wait in 3 years. That is why nobody watches for its end. Red Hat's MON-4725 was still "To Do". When it ends unseen, a team keeps a patch it no longer needs, or a security fix it could install. One public case: vitro-crate kept 92 lines of patch and 45 lines of test for 40 days after roc-validator 0.11.4 reached PyPI on 16 Sep 2026. The team did not use the app; with it, the wake would have come that day. How the numbers were made, and how far they reach, is in [`STUDIES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/STUDIES.md).

We ran the app on those 11 silent cases. On 9 Dec 2026 we made one work item for each on our development site, "Blocked by" the same public link. 10 were woken 6.5 to 16.0 seconds after they were made, each with its dates. 4 comments gave the install line. The other 6 fixes were in a release but on no registry, so those comments gave the release link. The 11th showed a fault: for kroxylicious the app read a Maven artifact name that stopped in 2023. We fixed it the same hour, and that work item woke on its next check. The public copies had waited a median 32 days.

## Innovation/Idea

The headline case: aiohttp pull request 13830, "Fix secure shared cookie", was merged into master on 27 Sep 2026. Master is the 4.0 line, with no release. The fix shipped only as a copy in 3.14.4, on PyPI on 5 Oct 2026. The pull request says "Merged"; the release that holds it is on another branch. Out for Delivery finds it through the release notes and wakes the work item on 5 Oct.

What each tool sees, read 9 Dec 2026:

| Tool | Merged | Release that holds it | Copy on an older line | Version on the registry | Wakes the waiting work item |
| --- | --- | --- | --- | --- | --- |
| Link preview (GitHub Links for Jira) | Yes, the status | A pasted release link only | No | No | No: "not a workflow automation tool" |
| GitHub for Atlassian | Your own repos only | Your own repos only | No | No | No |
| Jira automation | "Pull request merged", your connected repos only | No | No | No | Only from your own repos |
| Dependabot, Renovate | No | No | No | Yes, for packages you already use | No: a pull request in your repo |
| Public Issues Status Checker (a server app, not shown by a Cloud search) | Only a status change of the issue | No | No | No | A comment when the issue's status changes |
| semantic-release (its GitHub plugin) | No | Yes, a comment on each issue the release resolves | Only where the project runs it on that branch | No | No: a comment upstream, only in projects that run it |
| GitHub release watching (Custom, Releases) | No | Every release of the repo, not which one holds your fix | Each release, unmarked | No | No: a notice to one person |
| Exalate (issue sync) | Not stated; each side sets up its own end | No; milestones to Fix Version only | No | No | No: it copies fields, it does not watch for a release |
| Unito (issue sync) | Repos you grant it access to | No | No | No | No: it copies fields both ways |
| Jira automation, incoming webhook | Only if something sends it a POST | No | No | No | Yes, when another system calls it |
| Dependabot alerts | No | No | No | A fixed version from the advisory, for your own repo | No: no Jira |
| **Out for Delivery** | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** |

The headline case, side by side (read 9 Dec 2026):

| What you use | What it tells you about aiohttp pull request 13830 |
| --- | --- |
| Link preview | "Merged", from 27 Sep 2026. True, but master has no release. |
| GitHub release watching | 2 release notices from 27 Sep to 9 Dec 2026 (3.14.4, 3.14.5). The fix is named on line 356 of the 3.14.4 notes. |
| semantic-release | Nothing. aiohttp does not run it: the 6 comments on the pull request are all from bots on 27 Sep 2026, and none says it shipped. |
| Dependabot, Renovate | A pull request for 3.14.4 only if your repo already lists aiohttp, with no word that it holds this fix. |
| Out for Delivery | The copy of the fix in 3.14.4 is on PyPI since 5 Oct 2026. The waiting work item wakes that day with `pip install aiohttp==3.14.4`. |

Dependabot and Renovate start from a package you already use and open a pull request when any new version exists. Out for Delivery runs the other way: from a waiting work item to the release that holds its fix, and then to the version on the registry.

Searched by hand in the Atlassian Marketplace on 10 Dec 2026, Jira and Cloud, first page only, for "upstream fix", "github issue status", "release notification", "dependency release" and "npm release": no app's name or summary says it follows a fix in another project to a release or a registry version. The nearest were apps that link or sync GitHub issues and pull requests with work items, and apps for vulnerable components. This is not a full survey ([`records/marketplace-hand-search-2026-12-10.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/marketplace-hand-search-2026-12-10.md)). The wake also quotes the workaround the work item names, so the team knows what to take out. Rovo answers "Which fixes arrived this week?" for the whole site, and a coding agent can ask the same through the Model Context Protocol once a site administrator switches on the app's external tools under Connected apps.

The advice on an open issue is not new. Tested on past cases, "Likely a long wait" was right 95.7 times in 100, and the plain rule "open over 30 days" was right 96.8 times in 100, so it is no better than the plain rule "open over 30 days" (the backtest in [`STUDIES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/STUDIES.md)). The new part is finding the release copy, as in the aiohttp case above.

## Privacy, permissions and cost

Only public links and package names leave Atlassian. The install asks for two manage scopes because Jira's API needs them: `manage:jira-configuration` to make and remove the starter project, and `manage:jira-project` to put the "Upstream fix" field on a project's screens. Both run only behind a Jira administrator check, and a test fails if any other path reaches them. A wake writes as the app, so tracking, stopping or waking from the panel or Rovo needs the right to edit that work item: the server asks Jira as the person, and no clear yes means no. A link found in text counts only when its writer may edit the work item too: for a comment, the app asks Jira about that account, so a portal customer cannot start a wake. On a service project the wake is an internal note and quotes only comments the customer can already see (run live on 10 Dec: [`records/internal-note-ito-9689.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/internal-note-ito-9689.txt)). One work item tracks at most 5 links.

A monthly fair use cap for each site, enforced on the server, bounds what one site can use: Forge's free compute is for the whole app, enough for about 331 sites that use their whole cap. Past it, checks and new outside reads stop until next month; every screen and Rovo show the last good read with its time and say "Monthly fair use reached. New reads resume next month." Atlassian drops work item changes that touch neither the summary nor the description before the app runs, so a priority or status change costs nothing.

## What is not built

GitHub and gitlab.com only. A gitlab.com fix reaches "On the registry" (a test work item on our development site: ase merge request 4325, tag 3.30.0, ase 3.30.0 on PyPI), and its advice reads the project's own GitLab releases (or tags) and issues. Private repositories are not read. A team-managed project keeps its own fields, so its admin adds the "Upstream fix" field there: Jira's API edits screens of company-managed projects only.

## Built with

Atlassian Forge, Jira Cloud, Forge Custom UI, Forge resolvers, Forge key value storage, Forge events and queues, Forge scheduled triggers, Jira custom field, Jira issue context, Jira dashboard gadget, Rovo agent, Rovo actions, Rovo skills, Model Context Protocol, GitHub REST API, npm registry API, PyPI JSON API, deps.dev API, OSV API, TypeScript, React, Vite, Vitest, Node.js, esbuild, Playwright.

## Category and bonus prizes

Apps for Software Teams. Bonus prize: Best Agents (Rovo agents). It also uses the Model Context Protocol: a coding agent can call 4 of the app's tools once a site administrator turns them on under Connected apps.

## Evidence

Short names in this table (test projects, studies, rules) are explained in the last section.

[`JUDGES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/out-for-delivery/JUDGES.md) walks the steps. [`SOURCES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/SOURCES.md) names the source of every fact. [`STUDIES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/STUDIES.md) indexes the raw study files.

| Claim | File |
| --- | --- |
| The wake in the first picture: the starter work item on the production install, pydantic issue 13993 | [`SOURCES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/SOURCES.md) (still 00) |
| The 11 silent public cases run on the development site: 10 woken in 6.5 to 16.0 seconds, the 11th after the Maven fix | [`records/silent-replay-mp.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/silent-replay-mp.txt) |
| Rovo chat on the production install answering for pydantic 13993 and aiohttp 13830; each reply says the fix was copied into its release (v2.14.2, v3.14.4), word for word with times | [`records/rovo-live-production-2026-12-09.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/rovo-live-production-2026-12-09.txt); stills 24 and 26 |
| The Rovo action and MCP tool functions answering live (where_is_the_fix on aiohttp 13830, wait_or_work_around on uv 23576) | [`records/rovo-mcp-handlers-live.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/rovo-mcp-handlers-live.txt) |
| A live wake in an ordinary project: MOB-22 on the development site, "Blocked by" yt-dlp issue 17840, woken 4.3 seconds after it was saved | [`records/live-wake-mob-22.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/live-wake-mob-22.txt) |
| MP-10 and MP-11 on the development site, waiting live for uv issue 23576 and pnpm issue 18816 (both merged, in no release on 9 Dec 2026) | [`records/live-wait-mp-10-11.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/live-wait-mp-10-11.txt) |
| MP-11's wait ended on its own: pnpm 12.29.0 reached npm at 12:47 AM UTC on 10 Dec 2026, and the next hourly read woke MP-11 at 1:45 AM UTC | [`records/live-wake-mp-11.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/live-wake-mp-11.txt) |
| The vitro-crate case and its dates | [`studies/S3-cases.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/studies/S3-cases.txt); links in [`SOURCES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/SOURCES.md) |
| 31 of 670; about 72; 11 silent, median 32.4 days | [`STUDIES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/STUDIES.md) (headline numbers), [`records/silent-chart-rows.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/silent-chart-rows.txt) |
| About 89,400 open work items on the 17 sites link to GitHub | [`studies/S6-summary.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/studies/S6-summary.txt) |
| aiohttp 13830, copied to 3.14.4 | [`records/aiohttp-13830-transcript.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/aiohttp-13830-transcript.txt), the test named in [`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/TEST-RUN.md), [`SOURCES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/SOURCES.md) |
| The copied aiohttp fix waking a real work item on the production install: MYS-16, woken about 33 seconds after it was made, the comment saying the fix was copied into v3.14.4 | [`records/copied-fix-wake-mys-16-production.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/copied-fix-wake-mys-16-production.txt); still 27 |
| A GitLab fix on the registry (MP-8) | [`records/gitlab-wake-mp-8.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/gitlab-wake-mp-8.txt) |
| GitLab advice from the project's own releases (MP-12, ase merge request 4378: one release about every 109 days) | [`records/gitlab-advice-mp-12.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/gitlab-advice-mp-12.txt), the rule 57 tests named in [`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/TEST-RUN.md) |
| The comparison table and the Marketplace search by hand | [`SOURCES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/SOURCES.md), [`records/marketplace-hand-search-2026-12-10.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/marketplace-hand-search-2026-12-10.md) |
| 20 writes of one wake claim to real Forge storage at once, 1 won (live); 20 checks of one fix at once on a stand-in store (unit test) | [`records/lock-proof.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/lock-proof.txt); the test named in [`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/TEST-RUN.md) |
| The wake lists the workaround (MP-9) | [`records/workaround-wake-mp-9.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/records/workaround-wake-mp-9.txt) |
| 389 tests pass; 23 more are skipped: the recorder, which reads live answers only when asked | [`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/TEST-RUN.md), [`RULES-OFF.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/RULES-OFF.md) |

## Appendix: the short names

Names used here: MOB, MOBL and MP are ordinary test projects on the app's development site (a key such as MP-10 is one work item there), and OFDS is the starter project the app makes; S1 to S8 are the studies in [`STUDIES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/STUDIES.md); "rule N" is a rule of the app in [`RULES-OFF.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/out-for-delivery/RULES-OFF.md), each with a test that fails when the rule is switched off.
