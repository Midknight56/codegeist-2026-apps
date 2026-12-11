# Out for Delivery: Marketplace listing

## Name

Out for Delivery

## Tagline

Track the outside fix your work item waits for, from the report to the version you can install.

## Devpost tagline

Wakes your Jira work item on the day the outside fix it waits for can be installed. On 17 public Jira sites, 11 of 31 such work items still have no comment, a median 32 days after it shipped.

## Summary

Out for Delivery follows a public GitHub issue or pull request through fixed, released and on the registry, and wakes the Jira work item that waits for it.

## More details

Your work waits on a bug in someone else's project. The issue closes, and weeks later a release holds the fix, and nobody notices.

Paste the link on a work item, or write "Blocked by" and the link. Out for Delivery shows four stops: Reported, Fixed, Released and On the registry. Each has its date and the place it was read, and it never names a stop it cannot prove.

When the fix arrives, the work item gets one comment with the line to install it. The flag comes off, and it can move to a status you pick.

The "Upstream fix" field works in search, boards and automation. A dashboard gadget lists the fixes that arrived this week.

Ask the Out for Delivery agent in Rovo where a fix is, or whether to wait or work around.

## Highlight 1

Title: It wakes the work item

Summary: When the fix can be installed, the work item gets one comment with the dates and the install line, the assignee is mentioned, and the flag comes off.

Caption: A work item woken by the app.

Screen to capture (not listing text): A work item in Jira after the wake, with its comment and panel

## Highlight 2

Title: Four stops, each proved

Summary: The fix, the first release that holds it, and the version on npm, PyPI, crates.io, Maven Central or the Go module index, each with its date and where it was read.

Caption: Four public fixes, read live.

Screen to capture (not listing text): The app page with the box "Track your first fix" and the live examples

## Highlight 3

Title: Every waiting work item in one place

Summary: Tracked work items are grouped by what arrived, what is on the way, and what is not fixed yet.

Caption: The tracked work items.

Screen to capture (not listing text): The app page after the starter project

## Release summary

First release: follow outside fixes and wake the work items that wait for them.

## Permissions and why

| Scope | Why |
| --- | --- |
| `read:jira-work` | Reads the work items you track, the links written in them, and the field list. |
| `write:jira-work` | Writes the wake comment, takes the flag off, and moves the status you chose. |
| `read:jira-user` | Knows who tracked a fix, and mentions the assignee in the wake comment. |
| `manage:jira-configuration` | Makes and removes the starter project. |
| `manage:jira-project` | Puts the "Upstream fix" field on a project's screens when an administrator asks: the starter project, or any company managed project. |
| `storage:app` | Keeps trackers and what was read in Atlassian's storage for your site. |
| `report:personal-data` | Reports stored account ids to Atlassian every week, so closed accounts are erased. |

## Outside connections

| Host | What is sent |
| --- | --- |
| `api.github.com` | The owner, project and number of a public issue or pull request, to read its state, merge, releases and tags. |
| `gitlab.com` | The project and number of a public issue or merge request, to read its state, releases and tags. |
| `registry.npmjs.org` | A package name and version, to see when it was published. |
| `pypi.org` | A package name and version, to see when it was published. |
| `api.deps.dev` | A package or project name, to find which package comes from a project and when a version was published. |
| `api.osv.dev` | An advisory id, to read which versions fix it. |

No people's names, no work item text and no code is sent.

## Third party account needed

No.
