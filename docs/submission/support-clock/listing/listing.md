# Support Clock: Marketplace listing

## Name

Support Clock

## Tagline

See what you run that its maker no longer fixes.

## Summary

List the software and devices you run. Support Clock reads each public end of support date, shows what is past or near it, and holds each item until someone decides.

## More details

Old software stops getting fixes on a date its maker publishes. Teams find out late.

Type what you run, paste a table or drop files. Each item gets its date from the public list at endoflife.date, with the source. Red means past support. Amber means it ends soon. "No date published" is never read as fine.

End each item in one of three ways: upgraded, retired, or an exception with a reason and an end date. A Jira administrator approves exceptions, 180 days at most unless you change it. When the date passes, the card turns red again.

Open one upgrade work item per component. Ask the Support Clock agent in Rovo what ends soon. Dates come from code, not the model.

It does not scan your servers. You tell it what you run.

## Highlights

### Highlight 1

Title: The signature reaches your code

Summary: A file check names who signed for a runtime past support and until when, and refuses one nobody signed for.

Caption: A file check with one signed runtime and one refused.

Screen to capture (not listing text): Check a file, after one exception is saved

### Highlight 2

Title: Everything with its clock

Summary: One board shows what is past support, what ends soon and what is held by an exception, each with the days left.

Caption: The board with its row of clocks.

Screen to capture (not listing text): Board tab after loading the starter content

### Highlight 3

Title: The date and where it came from

Summary: Open a card to see the end of support date, its public source, and the three ways to end it.

Caption: One component card with its date, source and choices.

Screen to capture (not listing text): A red card, opened

## Release summary

First release: end of support dates and decisions inside Jira.

## Permissions, one reason each

* `read:jira-work`: Reads projects and the work items the app made.
* `write:jira-work`: Makes upgrade work items when you ask.
* `read:jira-user`: Records who approved or asked for an exception, and keeps that name current.
* `manage:jira-configuration`: Makes and removes the starter project.
* `read:graph:user:atlassian`: Finds your own teams.
* `read:graph:team:atlassian`: Shows the names of those teams.
* `report:personal-data`: Reports stored account ids to Atlassian every week, so closed accounts are erased.
* `storage:app`: Keeps the app's own records in Atlassian's storage for your site.

## Outside services

* endoflife.date: Receives the name of a product from the public list, to read its dates. No names, versions or ticket text.

## Third party account needed

No.
