personal_data: yes
proof: apps/loan-home/server/index.ts:291 and packages/engines/loan-home/src/photo.ts:68 save the name and account id of who checked the facilities report into Forge storage; the loan also holds borrower contact details and the names of checkers.

# Loan Home privacy policy

Loan Home is run by Midknight Entertainment Ltd., Dartmouth, Nova Scotia, Canada. Questions go to adrian@midknightltd.com.

## What it reads

It reads your site as the person using it.

* Your account id, your display name, and whether you are a Jira admin.
* When you ask for the linked papers: titles of pages linked to or under the Confluence page picked in Settings, and your team names. It does not save them.
* The details and photos you enter.
* When a name on a check is your own account name, your account id beside it, so both can be erased together.
* When an admin adds a person, or you open a work item: matching names of people, and project names.

## What it stores

All in Atlassian's app storage for your site.

* Your loans: lender, borrower, the borrower's contact and address, dates, reason, values and insurance details.
* Condition records: marks, notes, and the names of people who checked, approved or decided something.
* Photos you add, saved as compressed copies.
* The name and account id of who checked a facilities report.
* Your museum name and conservator names.
* The people an admin named to make changes: account id and name.
* Suggestions made through the chat assistant, with the account id of who asked.
* Return summaries, work item keys, settings and a monthly usage count.

## Who can see it

Anyone on your site who can open the app sees the loans, names and photos. A box that a person adds to a work item opened from a mark shows that mark, its object and who looked at it. Only Jira admins and named people see the borrower's contact and address, or change a loan.

## What leaves Atlassian

Nothing. We have no server and the app calls no outside service. The app never sends a letter to a borrower. It only drafts the words. A work item you ask for, or that a date opens once you switch reminders on, is made in your own Jira, with the object or date and the borrower's name. "Attach the packet" puts the packet, photos included, on the work item you name, where its viewers see it. A paper you add to a loan goes onto a work item the same way; the app keeps its file name and the work item's key, not the file.

## The AI parts

The chat assistant is Atlassian's Rovo. The app calls no AI model of its own and no AI looks at your photos. Outside AI clients your people connect through Atlassian can read through a few tools, names included, under their own terms.

## How long we keep it

The data stays while the app is installed.

* Weekly, the app asks Atlassian which stored accounts closed. They leave the named list, and facilities reports, passed gates, reopened loans and checks filled in from the account show "Former member".
* Other names, such as who checked or approved, are plain text and stay with the loan.
* The same check takes a closed account id off waiting suggestions.

## Deleting it

"Remove the sample" removes the sample loan and all that hangs on it. Your own loans stay until an admin presses "Remove this loan".

Uninstall the app and Atlassian deletes its storage. Atlassian says it keeps it for 28 days first.

## What we never do

We do not sell data. There are no ads and no tracking. Our code writes no logs.
