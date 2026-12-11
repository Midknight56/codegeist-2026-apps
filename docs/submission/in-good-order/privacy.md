personal_data: yes
proof: `apps/in-good-order/src/service.ts:199` saves attached file names and file fingerprints on the work item and keeps them past 24 hours.

# In Good Order privacy

Last updated 9 December 2026.

Midknight Entertainment Ltd. of Dartmouth, Nova Scotia, Canada runs this app. Questions or requests go to adrian@midknightltd.com.

## What it reads

Your service requests and the files attached to them. The title, project, labels and who raised each request, so it can spot a file the same customer already sent. Your project list and permissions. The project lead's name, so it can say who gets a finished request. It reads no teams.

## What it saves

On your own work items, as hidden notes:

* file names, page counts and a fingerprint of each file
* each check result and the reason
* the name of the program that last saved a PDF, if it was saved again
* which files were sent before, and on which request
* which document you matched a file to
* your override reason, your reworded message and when a request was marked complete
* a mark with an end date when the month's use is spent, so that the workflow rule lets the request move

It also adds comments on the request when you send a message or mark it complete.

In Atlassian's Forge storage for your site: settings, document lists, proposed lists, keys of recently checked requests, a usage counter, and for each file fingerprint the keys of the requests it was checked on (at most 10), so a file sent before can be named. No file names and no account IDs are in that list.

Also there: a copy of each checked request's last result, with its file names and reasons, so it can still be shown when the month's use is spent. The copy is removed when the request is deleted.

It does not save the files or the text inside them. It saves no account IDs. File names can hold a person's name, so treat these notes as personal data.

## What leaves Atlassian

The app makes no calls to outside services. Everything runs on Atlassian's Forge hosting.

One thing to know. Atlassian lets people connect outside AI tools to some app actions (this is called MCP). If you set that up, the answers about a request go to the tool you connected.

## AI

The chat agent runs on Rovo, which is Atlassian's AI. It gets check results, file names and reasons. It never sees the files. The app uses no other AI model.

If something breaks, an error line can land in Atlassian's app logs, which I can read. A line with the request key is also written when the app marks a request because the month's use is spent. I use these lines only to run and fix the app.

## How long it is kept

The notes live as long as the work item. Delete the work item and they go with it. The list of recent requests holds at most 50.

If the app makes a practice project for you, it adds you as that project's admin.

"Remove the starter" deletes the sample request and its files. It also deletes the project, but only if the app made it and nothing else is in it.

When you uninstall, Atlassian keeps the app's Forge storage for 28 days. The app runs nothing at uninstall, so treat the notes and comments on your work items as staying until you delete them.

## The short version

No selling. No ads. No tracking.
