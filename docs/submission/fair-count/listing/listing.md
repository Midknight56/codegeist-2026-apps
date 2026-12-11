# Fair Count: Marketplace listing

## Name

Fair Count

## Tagline

Find the release that truly has more of a problem, not just the biggest one.

## Summary

Fair Count compares each release's share of each kind of ticket with everyone else's, using a published rule, and shows the counts behind every answer.

## More details

The release with the most tickets about a problem is often just the one with the most tickets. Counting alone blames the wrong one.

Pick two fields, such as fix version and a label. Fair Count counts them and asks whether a release has more of a problem than its share. It uses the proportional reporting ratio, a method long used to spot drug side effects, and shows the ratio, its range and the four counts behind it.

Open a work item for a result, or dismiss it with a reason. See what is new since last time. Ask the Fair Count agent in Rovo. Code works out every number, and a note with a wrong number is refused.

Try it with starter content that one button removes. A result is a reason to look, not proof of a cause.

## Highlights

### Highlight 1

Title: Count against share

Summary: Two columns side by side show which release the raw count blames and which release truly has more than its share.

Caption: The two bar columns, count against share.

Screen to capture (not listing text): Two bars tab after loading the starter content

### Highlight 2

Title: Every number can be checked

Summary: Open a result to see the four counts, the ratio, its range and the rule that decided it.

Caption: The heat map with one cell opened.

Screen to capture (not listing text): Heat map tab, the teal cell opened

### Highlight 3

Title: Only what is new

Summary: See what newly went above its fair share, open a work item for it, or dismiss it and say why.

Caption: The list of new results.

Screen to capture (not listing text): New since last time tab

## Release summary

First release: share based ticket counting inside Jira.

## Permissions, one reason each

* `read:jira-work`: Reads the two fields you pick from the project's tickets.
* `write:jira-work`: Makes work items, comments and labels when you ask.
* `read:jira-user`: Reads your own account id to name you lead of the starter project.
* `manage:jira-project`: Makes and removes the starter versions.
* `manage:jira-configuration`: Makes and removes the starter project.
* `read:graph:issue:jira`: Finds what is linked to a ticket.
* `read:graph:deployment:external`: Shows linked deployments for a result.
* `storage:app`: Keeps the app's own records in Atlassian's storage for your site.

## Outside services

None. The app calls no service outside Atlassian.

## Third party account needed

No.
