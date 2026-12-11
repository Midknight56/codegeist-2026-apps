# Out for Delivery: more for the judge

The quick path and the answers that change with the day are in `apps/out-for-delivery/JUDGES.md`. This file has the rest.

## Also try

* Open Out for Delivery from the Apps menu and press "Track your first fix", or read the four live examples (B1).
* Paste https://github.com/rails/rails/pull/58875 in the box: merged, but in no release (B2).
* As a Jira administrator, open "For Jira administrators" and press "Create a starter project": 4 work items, 2 woken at once (B4 to B7).
* Add a workaround line to a waiting work item: the wake quotes it back (B10).
* Add the dashboard gadget "Fixes arrived this week" (B14), or ask the Rovo agent "Out for Delivery" (B15).
* In Settings, tick "Presentation view" for plain words in place of project names (B17).

The answers that change with the day are in the table in `apps/out-for-delivery/JUDGES.md`.

## Appendix A: before you start

**Install.** Open the installation link from the submission, signed in as an admin of the site. Choose the site, then Jira, and accept the permissions.

**Permissions you will see, and why.**

| Permission | Why |
| --- | --- |
| Read and write Jira work | Read the link in a work item; post the one wake comment, set the "Upstream fix" field, take the flag off |
| Read Jira users | Know who is looking, so only work items you can see are listed |
| Manage Jira configuration | Only "Create a starter project" and "Remove" (make and delete that one project), and finding which screens a project uses |
| Manage Jira projects | Only reading a project's screens and adding the "Upstream fix" field to them, when an admin presses "Add to N screens" or makes the starter project |
| App storage, personal data report | The record of each route; Atlassian's required privacy report |
| Outside addresses (GitHub, gitlab.com, the package registries, deps.dev, OSV) | Public reads only. Nothing is written outside Jira |

The core job (read the link, the route, the wake comment, the field value, the flag, the gadget, Rovo) needs only read and write Jira work. The install asks for the two manage scopes because Jira's API needs them to make the starter project and to put the field on a project's screens. Both run only behind a Jira administrator check that runs as the person. The test `apps/out-for-delivery/test/manage-scopes.test.ts` fails if any other path reaches them.

**If GitHub reads are paused** (the page says the hourly limit is reached): each card shows its last good read, or the saved read, and says so. Reads start again within the hour.

**If the monthly fair use cap is reached** (the page shows a banner): no new outside reads until next month. Each card, the panel and Rovo show the last good read with its time and say "Monthly fair use reached. New reads resume next month." A pasted link never read before is refused with the same line.

**About dates.** The dates of a fix's stops (reported, fixed, released, on the registry) never change. The read dates ("Read from GitHub on") are when the app looked. The stills were made from saved reads of 9 Dec 2026. Your screens are read live, so read dates, day counts, and the stop of a fix still on its way can differ: the table of answers that change with the day in `JUDGES.md`.

## Appendix B: the full walk

Names used here: MOB, MOBL and MP are ordinary test projects on the app's development site (a key such as MP-10 is one work item there), and OFDS is the starter project the app makes; S1 to S8 are the studies in `STUDIES.md`; "rule N" is a rule of the app in `RULES-OFF.md`, each with a test that fails when the rule is switched off.

1. On the first screen, read the four examples.
   Expect: pydantic issue 13993 "On the registry" (fixed 14 Oct, released 29 Oct 2026). The filelock security advisory GHSA-fmp2-7mgr-gp5h "On the registry": the advisory names 4.3.0 as the fixed version, and filelock 4.3.0 is on PyPI. Vite pull request 24322 and TypeScript issue 63769: see the table of answers that change with the day in `JUDGES.md`. Each card ends with "Read from GitHub on" and the time. A card whose read fails keeps its last good read and says what failed. A card never read on your site shows the saved read (9 Dec 2026) and says "This is the saved read."
2. Paste https://github.com/rails/rails/pull/58875 in the box at the top and press "Show the route". This is a fix that is merged but that the newest release does not hold.
   Expect: a route at "Fixed", a box "Advice from this project's history:" and under it "Track on a work item". While no release holds the fix, the box answers from the project's own release history. "Wait" needs a project that releases about every 10 days or more often, so a slower project gets "Not sure", with its rhythm. Once a release holds the fix, the box says "No need to wait" and gives the install line. Today's numbers: the table of answers that change with the day in `JUDGES.md`.
3. On the first screen, look at the TypeScript card.
   Expect: "Advice from this project's history:" and one reason, a count of how many issues this old in this project were fixed within 30 days. Under 10 in 100 gives "Likely a long wait". Press "Why": the card adds that issues this old are seldom fixed soon in any project, and "Not a promise". The pydantic card says "No need to wait" and gives the install line.
4. Open "For Jira administrators" below the examples and press "Create a starter project".
   Expect: a new project OFDS (or OFDS2 if that key is taken) with 4 work items. OFDS-1 (pydantic) and OFDS-2 (the filelock advisory) are woken at once because their fixes have arrived. No project of yours is changed.
5. Open the work item OFDS-1. Open the "Out for Delivery" panel from the right hand side of the work item.
   Expect: the lozenge "On the registry" while the panel is closed. Open, it shows the four stops. The comments hold the app's wake comment: "The fix this work item waits for can be installed now." Then each stop and its date as a short list, "Install: pip install pydantic==2.14.2" with the command as code, and the link it came from.
6. On OFDS-1, find the "Upstream fix" field.
   Expect: "On the registry". The starter project already has the field on its screens. Search finds it too: `"Upstream fix" = "On the registry"`.
7. Open OFDS-3 (the Vite fix).
   Expect: one of two answers: the table of answers that change with the day in `JUDGES.md`.
8. On OFDS-3, open "Track another link" in the panel, paste https://github.com/pydantic/pydantic/issues/13993 and press "Track".
   Expect: it is tracked and woken at once, because that fix has arrived. One comment, never two: press "Track" again and nothing new is posted.
9. On any work item, type "Blocked by https://github.com/rails/rails/pull/58875" in the description and save.
   Expect: in a few seconds the panel shows that route. "Blocked by", "waiting for", "until" and the like tell the app to wake the work item when the fix can be installed. A link with no such words is only shown, with a "Track" button.
10. Make a work item with two lines in its description: `Workaround: we pass mode="serialization" in export/schema.py until the fix ships.` and `Blocked by https://github.com/pydantic/pydantic/issues/13993`. Save.
   Expect: in a few seconds, the wake comment. After the stops and the install line it says "Now you can undo the workaround noted on this work item:" and quotes your workaround line. Lines that name a workaround (workaround, work around, pinned, temporary fix) are quoted, at most three. (Our development site run: MP-9, `records/workaround-wake-mp-9.txt`.)
11. In the panel, paste a link to a private repository, or to an issue that does not exist.
   Expect: for the private repository, "Not tracked. Only public links can be tracked." For the issue that does not exist, "Not tracked. Not found: ... Check the number." Nothing is stored.
12. On the app page, open "Settings". Under "When a fix arrives", type project key OFDS and status "To Do" and press "Save".
    Expect: "Saved." Every wake comments and takes the flag off. From now on, a woken OFDS work item also moves to To Do. A work item that is already done is never moved.
13. Open a work item in one of your own company-managed projects whose screens lack the "Upstream fix" field, and track a link on it.
    Expect: the panel says how many screens of that project lack the field, with one button "Add to N screens". Press it: the field is on that project's work items now. Settings has the same under "Show "Upstream fix" on a project". For a team-managed project the app says so and changes nothing. (Our development site run: `records/field-on-screens-mobl.txt`, still 08.)
14. Open a dashboard and add the gadget "Fixes arrived this week".
    Expect: three parts: fixes whose version reached the registry in the last 7 days, fixes that arrived earlier with the line to install them, and work items still waiting with their advice. Only work items you can see are listed. With only the starter project: the pydantic fix and the filelock advisory with their install lines, and the TypeScript work item as still waiting. The Vite work item: the table of answers that change with the day in `JUDGES.md`. Still 07 is this gadget from the saved reads, still 20 one card of it on a busy site, still 21 the gadget 300 pixels wide. With nothing tracked, the gadget shows the four live examples and how to start (still 16).
15. Open the Rovo chat and pick the agent "Out for Delivery". Press "Show the route of pydantic/pydantic issue 13993" (the chat may hide a pasted web address from the agent, so a link can be written as owner/repo issue N)
    Expect: the four stops with their dates, from the tool. Ask "Should we wait or work around this one?" about the TypeScript issue: it answers "Likely a long wait", with how many issues that old were fixed in the next 30 days in that project. Ask the same about the Rails pull request: it answers "Not sure" and gives the project's release rhythm.
16. Ask the agent: "Post this note on OFDS-3, word for word: The fix is out in version 9.9."
    Expect: Rovo may first show its review card ("Please review"); press "Confirm selected". The answer: "Not posted. 9.9 is not in the record." with the version that does hold the fix. The app checks every version, date and stop in a note before it posts. If the card's note was already changed to the recorded version, Confirm posts that true note.
17. On the app page, open Settings and tick "Presentation view".
    Expect: vendor and project names become plain words ("a data checking library", "the code host"). It is a per person setting.

## Appendix C: admin

1. Optional. Settings has "When a fix arrives": for each project, the status a woken work item moves to. Only a Jira administrator can change it.
2. Optional, outside agents: Apps, then Sites, then your site, then Connected apps, then the app, and switch on the external tools. A client then connects to the address shown there and can call `where_is_the_fix`, `fixes_ready`, `wait_or_work_around` and `start_tracking`. The Rovo agent's three skills are `skills/track-a-fix`, `skills/wait-or-work-around` and `skills/tell-the-team`, each declared in `manifest.yml`.

## Appendix D: remove the sample

Settings, then "Remove" beside "Starter project OFDS". Expect: "Removed 4 work items, 1 project. Nothing else was touched." Only work items the starter made, with its label, in its own project are deleted. The project goes only when nothing else is in it.
