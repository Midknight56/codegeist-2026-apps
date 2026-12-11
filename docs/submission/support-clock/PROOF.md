# Proof for judges, in full

The long form of the "Proof for judges" lines of the write-up, as they were before they were cut to one line each.

### What the study found, and how

On 8 December 2026 the app's own file check read the version files of the 1,000 most starred projects on GitHub, each pinned to one commit. 260 of the active ones name what they run, and 61 of those name something past its end of support. A saved copy of the lines is read again by the reader: 213 of 214 give the same version (TEST-RUN.md). Datadog's [State of DevSecOps 2026](https://www.datadoghq.com/state-of-devsecops/) found a tenth of services on an end of life language or runtime. The measure is of projects on GitHub, not of Jira teams. It shows that old runtimes are common, not that a company keeps no record of them.

### One company, from a red card to a signed runtime

The sample is a company of 61 components, counted from 15 December 2026 so its numbers stay still (the board says "Counted from 15 Dec 2026, the day the starter data was made for. Press Today to count from today."). Auditors ask "what do we run that is past support, and who agreed?". NIST SP 800-53 Revision 5, control SA-22 (Unsupported System Components), says to replace components when the maker no longer supports them, and lists "documented approvals (including justification) for the continued use of unsupported system components" among the evidence an assessor examines (read in NIST's own catalog of the standard, SOURCES.md). A signed exception is that record. The board answers in one line: "14 past support with nobody's name on it. 0 signed for."

The billing service runs Node.js 20, which stopped getting fixes on 30 April 2026. The team cannot move before March. A member asks for an exception from the card, a Jira administrator approves it, and the server writes the administrator's name and the day. The card moves to "Held by an exception", so the board reads 13 past support.

A week later a coding assistant is asked to write a new service. It calls the check with `FROM node:20-alpine` and `FROM postgres:13` and gets this back (picture gallery/06-an-assistant-asks-before-it-writes.png, the app's own answer on the saved list):

> Do not start anything new on it. Dana Okafor signed for Node.js 20 on the billing service only, until 2027-03-15: "The vendor ships the fix in March". Use 22 (long-term support, supported until 2027-04-30).

> Do not use. Support ended 2025-11-13 and nobody has signed for it. Use 15 (supported until 2027-11-11).

The words come from code, so the assistant passes them on. The release after "Use" is the smallest step up: the oldest release newer than the one asked about that is still in support, and a long-term support release when the product has them. It is not the newest release unless that is the step. When the day passes, the card turns red again and its work item is told.

### Keeping the record honest, and keeping it filled

Support Clock counts the end of security fixes, and uses the end date, not the "maintained" flag (on 6 December the public list marked a release as maintained after its end date had passed). A release with no published date is never read as fine. Each card shows its source and the day it was read (picture gallery/08-every-date-shows-where-it-came-from.png). A red card ends in one of three ways: upgraded, retired with the record kept, or an exception with a reason, the administrator as approver and an end date inside the team's limit (180 days to start). A member can ask. Only an administrator approves, and the server checks that on each call.

The register fills without hand typing in two ways. "Add all" takes every match from a dropped set of project files. And `tools/check-pull-request.mjs` reads the Dockerfiles in a pull request, asks the same check, and exits with an error for each line past support that has no signature on the exported register. A signed line passes. This is a script the team puts in its own pipeline, not a setting in Jira. The folder `apps/support-clock/templates` holds a paste-ready `AGENTS.md` text that tells a coding assistant to call the check first and to obey each answer, and a GitHub Actions workflow that runs the script on every pull request that touches a Dockerfile.

### Agents, and what they may not do

The Support Clock agent in Rovo has 9 actions and 4 skills (picture stills/20-rovo-chat.png is its answer on the live site, record records/live-run-2026-12-09-rovo.txt; stills/24-real-site-check-a-file.png shows the same answer in the app). It never writes a date: the action saves the date from the public list. A request for an exception holds nothing until an administrator approves it. Through the Model Context Protocol (MCP, the open standard that lets an AI assistant call a tool), other agents can ask whether a version is supported, what is past support, how many days are left, which exceptions are open, and whether they may use what a project file names. Nothing is saved by that check. On a card, "Show your teams" reads the person's teams from the Teamwork Graph (Atlassian's map of people, teams and work), as that person.

### The closest usual ways

endoflife.date, a dependency update bot and a spreadsheet each hold a date or move a version up. None records who agreed to stay and until when. The comparison table is in SOURCES.md.

### Limits, privacy and cost

The app does not scan your servers. The register is as complete as the files your teams drop in or the pull request check reads, and the check lists any line it could not match, so a gap shows. Only product names leave the site, to read the public list. Everyone who can open the app sees the list, on purpose: it is a register for the whole company. Changing lead times or the exception limit needs an administrator. There are no paid calls.

