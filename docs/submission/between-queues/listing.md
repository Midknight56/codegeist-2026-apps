# Between Queues: Marketplace listing

## Name

Between Queues

## Tagline

Find the tickets that reach neither of your two queues, or both.

## Devpost tagline

Find the tickets that reach neither of your two queues, or both. XWiki's own release notes filter missed 3 fixed bugs with no component, and today 35 of its 204 release filters still miss 49 tickets.

## Summary

Between Queues runs two queue rules on one project, names every ticket that reaches neither queue or both, writes and tests the repaired rule, and saves the case as a check that runs the moment a saved filter is edited and once a day.

## More details

A queue for one component and a queue for every other component look like they split a project. They miss every ticket with no component, because Jira's != never matches an empty field. The same goes for owner, labels, priority and fix version.

Pick a project and two saved filters, service desk queues or typed rules. Between Queues reads them as you and shows the tickets in neither queue and in both.

Pick a service desk and it checks all of its team queues at once: every open request should reach at least one. It names the requests that reach none.

One button scans your saved filters and queues. It keeps the pairs that are meant to split a project and shows the repaired rule for each one that leaks.

Preview the repair on the same tickets before you change anything. Three to six queues get a repair too. Save the case as a check. When someone edits one of its saved filters, the check runs at once and names the changed words; it also runs once a day. A ticket back in the wrong place fails it by key.

Ask the Between Queues agent in Rovo for the same answer. If your saved filters hold a pair that leaks, the app opens on it. If not, it opens on a real public release. You can also add 10 sample tickets to an empty project you make, and remove them with one button.

## Highlights

### Highlight 1

Title: The tickets the totals hide

Summary: One line shows the tickets in scope, the missing ones and the ones in both queues, with each problem ticket between the two queues.

Caption: A real release notes filter and its plain opposite miss the 3 fixed tickets with no component. Next: preview the repair.

Picture (not listing text): listing/highlight-1.png and listing/crop-1.png (in the code repository), taken from the page build that runs the real check code on a small sample site (`apps/between-queues/tools/listing-shots.mjs`), 9 Dec 2026

### Highlight 2

Title: Your own pairs, in one click

Summary: The scan reads your saved filters and service desk queues, keeps the pairs meant to split one project, and gives the repaired rule for each.

Caption: Two pairs kept from your filters. One misses 4 tickets and gets the repaired filter text. One misses none today and gets a rule that also takes an empty value.

Picture (not listing text): listing/highlight-2.png and listing/crop-2.png (in the code repository), taken from the page build that runs the real check code on a small sample site (`apps/between-queues/tools/listing-shots.mjs`), 9 Dec 2026

### Highlight 3

Title: An edit, caught at once

Summary: Save the case. When someone edits one of its saved filters, the check runs at once, names the tickets now in the wrong place and strikes through the changed words. It runs once a day too.

Caption: A filter edited back to the old rule: the check fails at once, ticket by ticket, with the kind of new ticket it would drop.

Picture (not listing text): listing/highlight-3.png and listing/crop-3.png (in the code repository), taken from the page build that runs the real check code on a small sample site (`apps/between-queues/tools/listing-shots.mjs`). The page build dates the edit at the moment the picture is taken, in UTC: the picture reads "Dec 10, 4:03 AM", which is 9 Dec 2026, 11:03 PM in Jamaica

## Release summary

Find the tickets two queues miss, repair the rule, and catch the edit that breaks it again.

## Permissions an admin approves

| Scope | Why |
| --- | --- |
| `read:jira-work` | Run the queue rules and the scope as you, and read your saved filters and the projects you may see. When you remove the sample, read the title of each ticket the sample made, to check it is still a sample ticket before it is deleted |
| `read:jira-user` | Know who you are, so your saved checks are yours only, and read the display name of the person who edited a saved filter when the card is shown. Only the account id is stored |
| `read:servicedesk-request` | Read service desk queues and their rules |
| `read:filter:jira`, `read:jql:jira` | Receive Jira's event when a saved filter is edited, so a saved check that reads it runs at once |
| `write:jira-work` | Write a repair you confirm into a saved filter you own, with undo, and add the sample's 10 work items and two saved filters to an empty project you made |
| `storage:app` | Keep your saved checks, your settings, the daily results and the list of what the sample made |

The app cannot make, change or delete a project or a component. The sample goes into an empty project you make yourself in Jira (Spaces, Create space; Projects, Create project on some sites). "Add sample tickets" refuses a project that already has tickets, so it never writes into a team's real project. A test fails if a project or component permission comes back into the app.

## Outside hosts

None. The app calls no service outside Atlassian, and nothing is sent to us.

## Third party account needed

No.

## Category

Project management, IT and service management.

## Support

adrian@midknightltd.com
