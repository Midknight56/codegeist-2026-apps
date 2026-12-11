personal_data: yes
proof: apps/made-by/server/index.ts:334 saves names and account ids read from work items into Forge storage (packages/engines/made-by/src/own.ts, mergeWork).

# Made By privacy policy

Made By is run by Midknight Entertainment Ltd., Dartmouth, Nova Scotia, Canada. Questions go to adrian@midknightltd.com.

## What it reads

It reads your site as you, so it sees only what you may see.

* Your account id, your display name, and whether you are a Jira admin.
* When you ask it to read a project: who was assigned and when it was finished, who commented, logged time or changed a status, and on which day. It keeps the name, the account id and the day. It does not keep what anyone wrote.
* When an admin searches for a person: the names that match. Only a picked person is saved.
* When you ask it to find people in your pages: who worked on the pages of the space you chose. It shows them. Only those you add to the credits are saved, with name and account id.

## What it writes in Jira

Nothing, unless a Jira administrator switches on "Open one work item when a release goes out and the gate did not say CLEAR". Then, for each such release, it creates one work item in the project of that release, as the app. The item holds the release name, the day, the game name and the gate's words with their counts. It names no person. The app writes nothing else.

## What it stores

All in Atlassian's app storage for your site.

* A record per game: assets, licence lines, builds and file names.
* People on that record: name, account id, role, days worked, whether they left, the name and role they asked for, and any written opt out. You can also type people in by hand.
* The people an admin named to make changes: account id and name.
* Suggestions made through the chat assistant, with the account id of who asked.
* Saved statements, settings and a monthly usage count.

## Monthly fair use

Made By counts the server time your site uses in a month, as one number and a number of calls. The count holds nothing about a person. At the limit it asks Jira nothing until next month and shows the record to read only. The weekly erasing of closed accounts still runs.

## Who can see it

Jira admins and named people see the whole record. Other people see the credits and work days, without opt out notes, who left, or other people's account ids. Someone who opted out is not shown to them.

## What leaves Atlassian

We have no server and the app calls no outside service. With the build address on, your build system gets back one fixed word such as CLEAR or STOP.

## The AI parts

The chat assistant is Atlassian's Rovo. The app calls no AI model of its own. Outside AI clients your people connect through Atlassian can use a few tools, and what they read goes to them under their terms.

## How long we keep it

The data stays while the app is installed.

* Weekly, the app asks Atlassian which stored accounts closed. It removes their account id, wanted name, role and opt out, shows them as "Former member" and takes them off the named list. Work days stay.
* The same check takes a closed account id off waiting suggestions, and drops a role suggested for that person.
* Names typed in by hand with no linked account are not part of that weekly check.

## The build address

It is off unless a Jira administrator turns it on. A build system then sends a game name, a build name and file paths, with a key. The app keeps a fingerprint of the key, never the key, and the last five calls: time, build name, number of files and answer.

## Deleting it

"Remove the sample" removes only what the sample added. An admin can remove a whole game with its record.

Uninstall the app and Atlassian deletes its storage. Atlassian says it keeps it for 28 days first.

## What we never do

We do not sell data. There are no ads and no tracking. Our code writes no logs.
