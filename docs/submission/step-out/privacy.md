personal_data: yes
proof: `apps/step-out/src/store.ts:60` saves each person's declarations of interest in Forge storage under their account ID.

# Step Out privacy

Last updated 7 December 2026.

Midknight Entertainment Ltd. of Dartmouth, Nova Scotia, Canada runs this app. Questions or requests go to adrian@midknightltd.com.

## What it reads

Work items and who must approve them, including this quarter's approval records when the keeper looks back. People's names. It reads no teams. Your permissions.

## What it saves

In Atlassian's Forge storage for your site:

* your declarations: the firm, the kind of interest, the share, the dates and your note
* other names the keeper accepts for a firm, and any "does not block" reason
* who the keepers and deputies are
* the people the keeper asks in the yearly round
* a log of hand overs: the day, the work item, who stepped out and who came in, with no reason and no firm
* for an approver whom Jira's approvers field could not hold, the work item keys where the app keeps them, so a new declaration can be checked against that work
* your yearly "nothing new" answer
* suggestions that two names are one firm, and who made them
* the day you last used the app, plus settings

On your own work items: the firm's name, the approvers' account IDs, how many approvals are needed, a record of the last hand over and who stepped out. On a hand over it can change the approvers and add a comment. If the keeper turned on the block, it does this by itself when a conflicted approver is named.

It can send a Jira notification: to an approver with a declared interest, asking them to open Step Out before they decide, and to the keeper after a person hands over. Neither holds a reason or a firm's name.

These are sensitive. Only you and the register keeper can see your declarations. Others can see that approval was handed over, and who approves now.

## Monthly fair use

Step Out counts the server time your site uses in a month, as one number and a number of calls. The count holds nothing about a person. At the limit it reads nothing more from Jira until next month. You can still erase your declarations, and the weekly personal data report still runs.

## What leaves Atlassian

The app makes no calls to outside services. Everything runs on Atlassian's Forge hosting. Once a week it sends Atlassian the account IDs it holds, so closed accounts can be erased.

One thing to know. Atlassian lets people connect outside AI tools to some app actions (this is called MCP). If you set that up, answers about your own interests and routes go to the tool you connected.

## AI

The chat agent runs on Rovo, which is Atlassian's AI. Code decides every match, not the AI. The app uses no other AI model.

If something breaks, an error line can land in Atlassian's app logs, which I can read. I use it only to fix the problem.

## How long it is kept

Declarations are a register, so they do not expire by age. Press "Erase my declarations" to remove them. Your yearly answer and any keeper or deputy role stay until your account is closed. A weekly check then erases what the app stores about you.

Notes and comments on work items are not part of that check. They stay with the work item.

If the app makes a starter project for you, it adds you as that project's admin, makes you the keeper if there is none, and stores one declaration for a made up person.

"Remove the starter" deletes the project the app made. If you added work items to it, it deletes only the one the app made, and the project stays.

When you uninstall, Atlassian keeps the app's Forge storage for 28 days. Notes and comments on your work items stay until you delete them.

## The short version

No selling. No ads. No tracking.
