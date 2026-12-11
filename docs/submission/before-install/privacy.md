personal_data: yes
proof: apps/before-install/server/index.ts:329 and 352 save the approver's name and account id; line 691 saves an explanation under an account id and line 672 counts the daily chat checks by account id.

# Before Install privacy policy

Last updated 9 December 2026.

## Who runs it

Midknight Entertainment Ltd., Dartmouth, Nova Scotia, Canada. Questions go to adrian@midknightltd.com.

## What it reads

Your name and account id, your permissions, your list of projects, the work items used for approval requests, and pull requests linked to them. Once a week, the new display name of an approver whose name changed. A lockfile you drop in is read inside your browser.

## What it stores

All of it sits in Atlassian's Forge storage for your site:

1. Check results. They quote lines from public packages and can name the public account that published a version.
2. Approvals and refusals: package, version, your reasons, the date, and the approver's name and account id.
3. Requests and the work item each one belongs to.
4. Explanations you ask the agent to save, kept under your account id and shown only to you.
5. A daily count of chat checks per account id, so the daily limit works.
6. Settings, a list of what the starter content added, and a monthly usage count.

It writes to Jira when you ask: request work items, a small approval record on a work item (it includes the approver's name), a comment with the reasons written as you, and the starter project.

## What leaves Atlassian

Package names and version numbers only, to two public services:

1. registry.npmjs.org, to download a package you check and look up the packages it depends on.
2. api.osv.dev, to ask if a version is known to be bad. A lockfile check sends the name and version of each package in the file, including private package names if it has any.

No people's names, no ticket text and no code of yours is sent. Packages are read as text and never run.

If you or your admin connect an outside AI tool to Atlassian, that tool can use some of Before Install's actions and gets the answers.

## AI

The agent and skills run in Rovo, which is Atlassian's AI. What you type in chat and what the app answers go through Rovo. We use no other AI model. Rules in code make every finding.

## How long, and how to delete

Approvals are a record, so they stay. Once a week the app tells Atlassian which account ids it holds. For closed accounts, the approver's name becomes "Former member", and the account id, saved explanations and chat count are erased. If a name changed, the app reads the new one. The same weekly job deletes the chat counts of earlier days for everyone. It runs even after the monthly fair use limit is reached.

"Remove the sample" removes only what the starter content added. When you uninstall, Atlassian keeps the app's storage for 28 days and then deletes it. Work items in Jira are yours and stay in Jira.

Need help removing something? Email us.

## Selling, ads, tracking

None. We do not sell data. There are no ads and no tracking.
