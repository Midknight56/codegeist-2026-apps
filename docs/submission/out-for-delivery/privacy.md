personal_data: yes
proof: apps/out-for-delivery/server/tracking.ts:173 saves the account id of the person who tracked a fix on each tracker (field `by`); apps/out-for-delivery/server/jira.ts:218 saves the list of those account ids (`od:accounts`); apps/out-for-delivery/server/index.ts:89 keys each person's Presentation view setting by account id (`od:pres:<id>`).

# Out for Delivery privacy policy

Last updated 9 December 2026.

## Who runs it

Midknight Entertainment Ltd., Dartmouth, Nova Scotia, Canada. Questions go to adrian@midknightltd.com.

## What it reads in Jira

Your account id and whether you are a Jira administrator. The work items you open or track, and their summary, description and comments, to find links to outside fixes. The list of projects, only to make the starter project on a site that asks for one. Statuses, only to move a work item to the status an administrator chose.

Work item text is read inside Atlassian and is not stored. Only the links found in it are kept.

## What it stores

All of it sits in Atlassian's Forge storage for your site:

1. Trackers: which work item tracks which public link, when to wake it, when it was woken, and the account id of the person who tracked it.
2. Routes: what the app read about each public link (stops, dates, release names, versions). This is public data.
3. Settings: the status to move a woken work item to, per project.
4. Your Presentation view setting, under your account id.
5. A list of the account ids above, so they can be reported to Atlassian.
6. A list of what the starter project added, an hourly count of outside reads, and a monthly count of the server time your site used, with no person in it.

It writes to Jira only for a wake or a request: a comment, the flag, a status move, the value of its own field "Upstream fix", and the starter project.

## What leaves Atlassian

Public links and package names only, to six public services: api.github.com, gitlab.com, registry.npmjs.org, pypi.org, api.deps.dev and api.osv.dev. No people's names, no work item text and no code of yours is sent.

If you or your admin connect an outside AI tool to Atlassian, that tool can use four of the app's tools and gets their answers.

## AI

The agent and skills run in Rovo, which is Atlassian's AI. What you type in chat and what the app answers go through Rovo. We use no other AI model. Rules in code find every stop and check every note before it is posted.

## How long, and how to delete

Trackers stay until someone presses "Stop tracking". When a work item is deleted, its trackers are deleted too. Once a week the app tells Atlassian which account ids it holds. For a closed account, its id is removed from every tracker and its Presentation view setting is deleted.

"Remove" in Settings removes only what the starter project added. When you uninstall, Atlassian keeps the app's storage for 28 days and then deletes it. Comments and work items in Jira are yours and stay in Jira.

Need help removing something? Email us.

## Selling, ads, tracking

None. We do not sell data. There are no ads and no tracking.
