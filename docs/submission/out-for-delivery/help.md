# Out for Delivery help

## What it does

Out for Delivery follows a fix in someone else's project, from the report to the version you can install. Paste a public GitHub issue or pull request link, a GitLab issue or merge request link, or an npm or PyPI package version, and see four stops, each with its date and source: Reported, Fixed, Released, On the registry. On the registry is read from npm, PyPI, Go, crates.io and Maven. When the fix reaches the stop you chose, the app wakes the work item that waits for it, and it never names a stop it cannot prove.

## Install

A Jira administrator installs it on a Jira site. It needs no other account.

It asks to:

* read work items, and write the comment, flag, status and "Upstream fix" field of one that waits for a fix
* read user details, to know who tracked a fix
* manage configuration and projects, used only for the starter project and to put the field on a project's screens, both behind a Jira administrator check. The core job needs only read and write of work items
* report stored accounts to Atlassian, so closed ones are erased
* keep its records in Atlassian's app storage for your site

It reads public data from `api.github.com`, `gitlab.com`, `registry.npmjs.org`, `pypi.org`, `api.deps.dev` and `api.osv.dev`, and sends them only the link or package name.

## First steps

Open Out for Delivery from the Apps menu. When nothing on your site is tracked yet, the first thing is the box "Start here" with one primary button, "Track your first fix": it shows a live fix's route, and you name the work item to wake. Below it, four live examples, read from their public trackers: one fix that arrived, one security advisory whose fixed version is out, one fixed and not released, one not fixed yet.

Under the examples, a Jira administrator opens "For Jira administrators" and sees the line "See it wake work items on its own: a starter project tracks these four fixes." and the button "Create a starter project". It makes a new project with four work items, each tracking one example. The ones whose fix arrived are woken at once, so you see a real wake comment. Everyone sees, in the first box, the way that needs no setup: in any work item you can edit, write "Blocked by" and a public issue or pull request link, then save.

## Everyday use

**Track a fix on a work item.** Open its "Out for Delivery" panel, paste the link and press "Track". If the work item already tracks a link, open "Track another link" first. When the panel is closed, its lozenge shows the stop.

**Or just write it.** Type "Blocked by" or "waiting for" and the link in the description or a comment. The app tracks it within seconds, when whoever wrote that text may edit the work item. A link from someone who may only comment, or a portal customer who cannot edit, is not tracked, and the panel says so in one line. A link with no such words is only shown: press "Track" to track it.

**Pick when to wake.** On the app page, paste a link and press "Show the route". Under "Track on a work item", type the key and pick "Wake when fixed", "Wake when released" or "Wake when it can be installed" (the default). With no package on a registry, it wakes at Released.

**When it wakes.** The app comments once for each fix, with the dates and the line to install it, and mentions the assignee. If the work item names a workaround (a line with workaround, work around, pinned or temporary fix), the comment quotes that line under "Now you can undo the workaround noted on this work item", at most three lines. It takes the flag off. If an admin set a status for that project, it moves the work item there, unless it is already done. It also wakes once when the fix will not be made, and says so. On a service project that comment is an internal note, so the app never starts a message to a customer by itself. It quotes workaround lines only from comments the customer can already see, and never from a comment shown to one role or group.

**How often it reads.** By itself, the app reads a tracked fix again every 6 hours while it is only reported, and every hour once it is fixed or released. For 2 hours after a release it reads every 5 minutes. It stops once the fix can be installed or will not be made.

**Wait or work around.** Each card answers this from the upstream project's own history, in one verdict and one reason. Press "Why" for the rest.

* "Wait": the fix is merged, and the project releases about every 10 days or more often. The card says when the next release is due, or how late it is. It is a pattern, not a promise: in past cases about 8 in 10 such fixes shipped within 30 days, and the card says so.
* "Not sure" on a merged fix: the project has too few releases to tell, or releases less often than that. The card says which, and the share that shipped in past cases.
* "Likely a long wait": an open issue in a project that fixed under 10 in 100 issues that old within 30 days. It is a forecast, not an order: a plain rule (old issues are seldom fixed soon) does as well, so the card does not tell you to work around it. For an issue open over 30 days the card says that age alone tells, because issues that old are seldom fixed soon in any project. It is advice, not a promise: in past cases over 9 in 10 such issues were not fixed within 30 days, and the card says so.
* "Not sure" on an open issue: there is too little history to tell.
* "Work around": the fix was closed as not planned, or its release was withdrawn.

How these were checked is in `STUDIES.md`, in the backtest of the advice.

**Stop.** Press "Stop tracking" in the panel. You need the right to edit a work item to track a link on it, stop one or wake it, because the app then writes there itself. Anyone who can see the work item can read the route.

## Search, boards and automation

The "Upstream fix" field holds the stop: Reported, Fixed, Released, On the registry or Will not be fixed. Search with `"Upstream fix" = "On the registry"`. To show it on a project's work items, an administrator opens a work item there that tracks a link: the panel says how many screens lack the field, and one click on "Add to N screens" adds it. Or, in Settings on the app page, they type the project key, press "Check its screens", then "Add to N screens". The starter project has it already. Team-managed projects keep their own fields, so there an administrator adds it in the project's field settings.

## The dashboard

Add the gadget "Fixes arrived this week". It shows the fixes that arrived in the last 7 days on work items you can see, with the version to install, then up to 5 that arrived earlier and up to 5 still waiting. Before anything is tracked, it shows the four live examples, marked as examples.

## The Rovo agent

Pick the agent "Out for Delivery" in the Rovo chat. Ask where a fix is, what a work item waits for, which fixes arrived this week, or whether to wait or work around. For that last one it gives counts from the project's own history, not a promise: how often it released last year, or how many issues that old were fixed within 30 days.

When you ask, it can start or stop tracking, wake a work item whose fix has arrived, and post a short note on a work item. It refuses a note that names a version, a date or a stop the record does not hold.

Outside AI tools can use four tools once an admin switches on external tools for the app: `where_is_the_fix`, `fixes_ready`, `wait_or_work_around` and `start_tracking`.

## Settings

Only a Jira administrator changes them.

* **When a fix arrives**: for each project key, the status a woken work item moves to. Empty means no move.
* **Starter project**: create it, or "Remove" it.
* **Upstream fix on a project**: type its key and press "Check its screens".

"Presentation view", a tick box in Settings on the app page, is your own: plain words in place of project names, for screen sharing.

## Limits

* Links: issues and pull requests on GitHub, issues and merge requests on gitlab.com, and security advisories (a GitHub advisory page, an osv.dev page, or a GHSA or CVE id).
* Public links only. A private link is refused, and the app says only public links can be tracked.
* At most 5 tracked links on one work item, whether found in its text, added in the panel or started by Rovo.
* Up to 1,200 GitHub reads an hour for your whole site. That is the app's own cap, inside the 5,000 reads an hour GitHub gives the app (read from Forge on 9 Dec 2026). One read serves every work item that tracks the same fix, and an unchanged answer costs nothing. When the cap is used, the app waits and says so.
* A monthly fair use cap for each site, so the app stays free to run. Past it, automatic checks and new reads stop until next month. Every screen, the work item panel and Rovo still answer: they show the last good read with its time and say "Monthly fair use reached. New reads resume next month." A link you paste that the app never read is refused with the same line. One written in a work item is noted when someone opens its panel, which says it is not read yet. The app page shows a banner while it lasts.
* A fix copied to a release branch is found when the release notes name its pull request. If not, the card says so.

## Remove the sample and uninstall

Settings, then "Remove" beside the starter project. It deletes only the work items the starter made, and the project when nothing else is in it. Those deletes cannot be undone.

When you delete a work item, the app forgets what it tracked. When you uninstall, Atlassian keeps the app's storage for 28 days and then deletes it. Comments the app wrote stay in Jira, like any comment.

## Privacy

Only public links and package names leave Atlassian. The full policy: https://midknightltd.com/legal/out-for-delivery-privacy

## Contact

adrian@midknightltd.com
