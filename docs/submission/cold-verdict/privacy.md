personal_data: yes
proof: apps/cold-verdict/server/index.ts:518 saves the name and account id of the person who decided a hold into Forge storage.

# Cold Verdict privacy policy

Cold Verdict is run by Midknight Entertainment Ltd., Dartmouth, Nova Scotia, Canada. Questions go to adrian@midknightltd.com.

## What it reads

It reads your site as the person using it.

* Your account id, your display name, and whether you are a Jira admin.
* When the app looks up a quality team: your team names, or your Jira group names. It shows them and does not save them.
* The temperature files you give it, or pick from a work item's attachments.
* Your project list, and the names that match when an admin searches for a person.

## What it stores

All in Atlassian's app storage for your site.

* Your temperature files, with whatever is inside them. Long ones are squeezed; one too large even then is not kept.
* Records: id, short summary, lot number and file name.
* A short form of each record: its excursions, gaps and totals.
* Notes the agent tried to save and the check turned down, with the answer.
* In projects an admin chose: the work item key and name of a new logger file not yet judged.
* Product limits, and each version accepted before, with the name and account id of who accepted them.
* Hold decisions: the name and account id of who decided, the reason and the date.
* Notes on records.
* Suggestions made through the chat assistant, with the account id of who asked.
* The people an admin named to make changes: account id and name.
* Company name, column choices, settings and a usage count.

It writes to Jira for a hold you send there or a file you read from a work item: a work item with the record, lot, numbers and rule, a comment with the decision, name and reason, and the whole record as a comment when you press that button. In projects an admin chose, it also comments on a work item when a logger file is attached there.

## Who can see it

People on your site who can open the app can see its records, including the names on them. Only Jira admins and named people can change them.

## What leaves Atlassian

Nothing. We have no server and the app calls no outside service.

## The AI parts

The chat assistant is Atlassian's Rovo. The app calls no AI model of its own; plain code makes the verdict. Outside AI clients your people connect through Atlassian can read through a few tools, names included, under their own terms.

## How long we keep it

The data stays while the app is installed.

* Weekly, the app asks Atlassian which stored accounts closed. Their name on decisions and limits becomes "Former member", the account id goes and they leave the named list. The decision stays.
* The same check takes a closed account id off waiting suggestions.
* Names written inside notes or files are not changed by that weekly check.

## Deleting it

"Remove the sample" removes the sample records, their files and the sample product. If nothing of your own is left, notes, decisions and suggestions go too.

Uninstall the app and Atlassian deletes its storage. Atlassian says it keeps it for 28 days first.

## What we never do

We do not sell data. There are no ads and no tracking. Our code writes no logs.
