# First Pass: Marketplace listing

## Name

First Pass

## Tagline

Know what would fail store review before you send the build.

## Summary

Reads your build file in the browser, joins it with your store answers and your Jira work, and runs 55 rules across 8 stores. It says send or do not send, and why.

## More details

Store review is slow, and a rejection costs days. First Pass checks first.

Drop in an iOS build, an Android APK or a Forge manifest. The file is read in your browser and is never uploaded. Answer the store questions once. 55 rules for 8 stores run on both, and each result names its rule.

File a rejection under the rule it cites, and that rule is checked again before the next send. Check release notes against the store limit. Ask the First Pass agent in Rovo whether a release can be sent. Code makes every verdict, not the model.

Try it with starter content that one button removes. It does not send anything to any store, and it cannot promise a review will pass.

## Highlights

### Highlight 1

Title: Send it, or do not

Summary: One screen says whether the release would fail review, lists each blocker with its rule, and takes you to the answer or the file that fixes it.

Caption: The release desk with its verdict stamp and the list of blockers.

Screen to capture (not listing text): Release desk tab after loading the starter content

### Highlight 2

Title: Your build, read in your browser

Summary: The app reads what the file asks for and what kits it holds, then compares that with what you told the store.

Caption: Build check: facts read from the file, and where they differ from your answers.

Screen to capture (not listing text): Build check tab with a build file chosen

### Highlight 3

Title: A rejection is checked again

Summary: File what the reviewer wrote under the rule it cites. That rule is looked at again for the next version, so the same one does not bite twice.

Caption: The rejections list with the rule each one cites.

Screen to capture (not listing text): Rejections tab

## Release summary

First release: preflight checks for 8 stores inside Jira.

## Permissions, one reason each

* `read:jira-work`: Reads the work items and releases of the project.
* `write:jira-work`: Adds store impact tags when you ask, and makes the starter work items.
* `read:jira-user`: Reads your own account id to name you lead of the starter project.
* `manage:jira-project`: Makes and removes the starter versions.
* `manage:jira-configuration`: Makes and removes the starter project.
* `read:graph:issue:jira`: Finds what is linked to a work item.
* `read:graph:pull-request:external`: Shows linked pull requests.
* `read:graph:deployment:external`: Shows linked deployments.
* `storage:app`: Keeps the app's own records in Atlassian's storage for your site.

## Outside services

None. The app calls no service outside Atlassian.

## Third party account needed

No.
