personal_data: yes
proof: apps/fair-count/server/index.ts:217 keeps a count table built from Jira fields until the next count (longer than 24 hours); packages/engines/fair-count/src/fields.ts:36 turns a people field into display names if a team picks one.

# Fair Count privacy policy

Last updated 7 December 2026.

## Who runs it

Midknight Entertainment Ltd., Dartmouth, Nova Scotia, Canada. Questions go to adrian@midknightltd.com.

## What it reads

When you count, only the two fields your team picked, from tickets in one project, as you. So it never counts what you cannot see. It also reads deployments and component leads for a result you open, your permissions, and your account id when you make the starter project. Lead names are shown on screen and not saved.

## What it stores

All of it sits in Atlassian's Forge storage for your site, per project:

1. Your settings.
2. The last count table: the values of your two fields and how many tickets each has, plus up to 50 keys of unsorted work items.
3. Your list of results: when each was first seen, its work item, and the reason if you dismissed it.
4. A list of what the starter content added, and a monthly usage count with no names in it.

No ticket titles or descriptions are stored.

Heads up: if your team picks a people field as one of the two fields, the table holds those people's display names. A dismiss reason holds whatever you type.

It writes to Jira only when you ask: a work item for a result, a comment, a label, and the starter project.

## What leaves Atlassian

The app calls no outside service. Nothing is sent to us.

If you or your admin connect an outside AI tool to Atlassian, that tool can ask Fair Count questions and gets the answers.

## AI

The agent and skills run in Rovo, which is Atlassian's AI. What you type in chat and what the app answers go through Rovo. We use no other AI model. Code works out every number.

## How long, and how to delete

The count table is replaced each time someone who can edit the project counts again. Other stored items stay until you change them or uninstall. "Remove the sample" removes the starter work items, the count table and the records tied to the starter content.

When you uninstall, Atlassian keeps the app's storage for 28 days and then deletes it. Work items, comments and labels in Jira are yours and stay in Jira.

Need help removing something? Email us.

## Selling, ads, tracking

None. We do not sell data. There are no ads and no tracking.
