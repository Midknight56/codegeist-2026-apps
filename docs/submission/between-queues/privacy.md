personal_data: yes
proof: apps/between-queues/server/index.ts:118 keeps each person's saved checks under their Atlassian account id; a saved check holds ticket keys and rule text, and a rule such as `assignee = 5b10...` can hold another person's account id.

# Between Queues privacy policy

Last updated 9 December 2026.

## Who runs it

Midknight Entertainment Ltd., Dartmouth, Nova Scotia, Canada. Questions go to adrian@midknightltd.com.

## What it reads

When you run a check, the keys of the tickets in your scope and in each queue, as you. So it never counts what you cannot see. It also reads the text of the saved filters and service desk queues you pick, the list of projects, filters and queues you may see, and your permissions. To add the sample, it reads the work types of the empty project you pick.

It reads ticket text in one place only. When you press "Remove the sample", it reads the title of each ticket the sample made, to check that the ticket is still a sample ticket before it deletes it. It does not store that title. It reads no other ticket title, description or comment.

When someone edits or deletes a saved filter that a saved check reads, Jira sends the app the filter's id, name and rule, and the account id of the person who edited it. The app keeps only that account id. When it shows the check's card, it reads that person's display name from Jira, as the app, and does not store it.

## What it stores

All of it sits in Atlassian's Forge storage for your site:

1. Your saved checks, up to 20: a name, the scope, the two rules or filter ids, the keys of the tickets that went wrong and the queue each belongs in, and the last result. Only you can see or run them.
2. Your settings.
3. The result of the daily run of each saved check: when, Passed or Failed, which of the check's own remembered tickets failed, up to 12 other tickets now in neither queue or in both that Jira says you may see, the text of the two rules it read, and the rules at the last daily pass. After a filter edit it also keeps the filter's name and rule, the account id of the person who edited it, never their name, and the kinds of ticket not made yet that the edited rule would put in neither queue or in both.
4. Your saved service desks, up to 10: the desk name, each team queue's name and rule, the last result (when, Passed or Failed, up to 50 keys of requests in no team queue that you may see, and which queues changed), and the rules at the last pass.
5. If someone makes the sample (no admin is needed), a list of what the sample made, so it can be removed.
6. A list of the account ids that have saved checks or service desks, so the daily run can find them.

It stores no display name, email address or user name. The only people data it stores are account ids.

A typed rule is stored as you wrote it. If it names a person by account id, that id is stored too.

Once a day the app runs the saved checks and service desks again, in turn, as the app, because no person is signed in at that moment. It can see tickets you cannot. So it names the tickets you saved in the check that are now in the wrong place, and other tickets now in neither queue or in both only after Jira's own permission check says you may see them (Jira's "bulk permissions" call, for your account). If Jira does not answer, it names no other ticket, and on a saved service desk it names no request. Past the site's monthly fair use the daily run does not run at all. You can still undo a write and remove the sample then, so anything the app wrote can always be taken back. It also keeps the text of the two rules it read, so it can show what changed since the last daily pass. It never stores the key of a ticket Jira did not clear for you.

The app has no permission to make, change or delete a project or a component. It writes to Jira only in two cases: the sample (10 work items and two saved filters, added only to an empty project you made yourself), and a repair you confirm into a saved filter you own. That write runs as you. The app keeps the filter's old text in its storage on your site so you can undo it; only you can see or use that record.

## What leaves Atlassian

The app calls no outside service. Nothing is sent to us.

If you or your admin connect an outside AI tool to Atlassian, that tool can ask Between Queues questions and gets the answers, as you.

## AI

The agent runs in Rovo, which is Atlassian's AI. What you type in chat and what the app answers go through Rovo. We use no other AI model. Code works out every number.

## Deleting your data

Delete a saved check from the Saved checks page. "Remove the sample" deletes what the sample made. When the app is uninstalled, Atlassian keeps its storage for 28 days and then deletes it.
