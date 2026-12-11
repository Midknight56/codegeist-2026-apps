personal_data: yes
proof: `apps/my-year/src/store.ts:57` saves each person's draft in Forge storage under their account ID.

# My Year privacy

Last updated 7 December 2026.

Midknight Entertainment Ltd. of Dartmouth, Nova Scotia, Canada runs this app. Questions or requests go to adrian@midknightltd.com.

## What it reads

Your own work, using your own access: work items you finished, were given, reported or touched, with their history, comments and time logs. Wiki pages you wrote or edited. It reads no code reviews, goals or teams. It never lets you pick another person.

## What it saves

In Atlassian's Forge storage for your site, under your account ID:

* your draft
* your review form, if you pasted one in
* your view setting
* how many full counts you ran today (set to expire after 2 days)
* the day you last used the app
* a copy of your work list, set to expire after 10 minutes

Atlassian can take up to 48 hours to actually wipe expired data.

Your draft and work list can name other people if a title does, or if you type a name. The app shows your draft only to you.

If you export, it creates a new wiki page as you, in the space you pick. That page is yours and stays in your wiki.

If you turn on the weekly reminder, the app keeps the key of one work item of yours to send the message on, until you turn it off. The message names no work.

## Monthly fair use

My Year counts the server time your site uses in a month, as one number and a number of calls. The count holds nothing about a person. At the limit it reads nothing more from Jira or Confluence until next month. You can still read and erase your draft, and the weekly personal data report still runs.

## What leaves Atlassian

The app makes no calls to outside services. Everything runs on Atlassian's Forge hosting. Once a week it sends Atlassian the account IDs it holds, so closed accounts can be erased.

One thing to know. Atlassian lets people connect outside AI tools to some app actions (this is called MCP). If you set that up, your counts and work list go to the tool you connected.

## AI

The chat agent runs on Rovo, which is Atlassian's AI. It works with your own work list and draft. The app uses no other AI model.

If something breaks, an error line can land in Atlassian's app logs, which I can read. I use it only to fix the problem.

## How long it is kept

Press "Delete my draft" and your saved draft and the copy of your counted work are erased. Your own form and your view setting stay, and the count of today's runs lasts 2 days. Everything stored under your account is erased if you do not use the app for more than 365 days, or if your account is closed. Those two checks run weekly. A form a site admin sets for everyone holds questions only, nothing about a person. The app writes to Jira only to make and remove a starter project a site admin asks for.

If the app makes a starter project for you, it adds you as that project's admin.

"Remove the starter project" deletes the project the app made. If you added work items to it, it deletes only the ones the app made, and the project stays.

When you uninstall, Atlassian keeps the app's Forge storage for 28 days. Wiki pages you exported stay.

## The short version

No selling. No ads. No tracking.
