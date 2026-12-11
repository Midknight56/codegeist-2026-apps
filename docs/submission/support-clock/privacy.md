personal_data: yes
proof: apps/support-clock/server/index.ts:241 puts the approver's name and account id on an exception; apps/support-clock/server/rovo.ts:141 saves the name and account id of the person who asked.

# Support Clock privacy policy

Last updated 9 December 2026.

## Who runs it

Midknight Entertainment Ltd., Dartmouth, Nova Scotia, Canada. Questions go to adrian@midknightltd.com.

## What it reads

Your name and account id, your permissions, and your list of projects. Team names or a project lead's name, to show who might own a thing (shown, not saved). Work items the app made, when you remove the starter content. Once a week, the new display name of an account whose name changed.

A file that is given to the "check a file" tool is read in memory, inside the app, to find product names and versions. Its text is not stored.

## What it stores

All of it sits in Atlassian's Forge storage for your site:

1. Your list of components: product, version, name, owner, where it runs. The owner can be a person's name if you type one.
2. Decisions and their history. An approved exception holds its reason, the end date, and the approver's name and account id.
3. A waiting exception request holds its reason and the name and account id of who asked.
4. Settings, the links between components and work items, and a list of what the starter content added.
5. A copy of public support dates, and a monthly usage count with no names in it.

It writes upgrade work items (with any owner you typed) and the starter project to Jira when you ask, or daily if an administrator switches that on.

Everyone who can open Support Clock sees this list, names included.

## What leaves Atlassian

To get support dates, the app asks the public site endoflife.date about a product, using only that product's name from the public list. No names, versions or ticket text go there.

If you connect an outside AI tool to Atlassian, it can ask Support Clock questions and gets the answers, approver names included.

## AI

The agent and skills run in Rovo, which is Atlassian's AI. What you type in chat and what the app answers go through Rovo. We use no other AI model. Dates come from code.

The app logs one line per chat action (action and outcome) and per retried batch (field names only). Those hold no names and nothing you typed. It also logs a short line when a screen call or the daily run fails. That line can hold something you typed, such as a version number, or Jira's own error words. We can see these logs.

## How long, and how to delete

Stored items stay until you change them or uninstall. Past decisions stay in a component's history, names included, until you delete the component. "Remove the sample" removes only what the starter content added.

Once a week the app tells Atlassian which account ids it holds. If an account was closed, its name becomes "Former member" and the account id is erased. The decision stays. Changed names are read again. This runs even after the monthly fair use limit is reached.

An owner you type or paste is plain text. The app cannot match it to an account, so it stays until you uninstall.

When you uninstall, Atlassian keeps the app's storage for 28 days and then deletes it. Work items in Jira are yours and stay in Jira.

## Selling, ads, tracking

None. We do not sell data. There are no ads and no tracking.
