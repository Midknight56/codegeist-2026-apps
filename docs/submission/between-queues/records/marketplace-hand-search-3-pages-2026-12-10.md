# Marketplace hand search, 3 pages for each of 8 search words (10 Dec 2026)

Read by the lead in a browser, about 11:55 AM to 12:05 PM Jamaica time (UTC-5), on marketplace.atlassian.com,
with the filters Jira and Cloud. The site's robots.txt does not block /search.

Search words (ours): `unassigned tickets queue`, `queue coverage`, `JQL filter gap`, `tickets not in any queue`,
`filter audit`, `JQL validator`, `saved filter monitor`, `service desk queue audit`.

Pages read: pages 1, 2 and 3 of each word (URL parameter pageNumber), 18 app tiles a page, so 432 tiles in all,
with repeats. Totals the site showed: "Showing 598 matches" for `queue coverage`, "Showing over 1,000 matches"
for the other 7.

How each tile was read: its name, its maker and its one-line summary. A tile was kept when that text matched
queue gaps or overlaps, coverage, filter or JQL checks, audits or monitors. Full listings were not read, except
Queue Coverage for JSM (below). So an app whose one-line summary hides such a feature could be missed.

## Apps that touch queues or saved filters

| App (maker) | One-line summary on the tile | Seen under | What it does, from the tile |
| --- | --- | --- | --- |
| Queue Coverage for JSM (ProfitSignal Labs) | "Find active service requests outside your selected operation..." | unassigned tickets queue p2, queue coverage p1, tickets not in any queue p2, service desk queue audit p2 | Finds service desk requests in none of the chosen queues |
| Smart Filter Manager for Jira (TechLead) | "Find invalid, duplicate, and orphaned Jira JQL filters..." | JQL filter gap p1, filter audit p1, JQL validator p1, saved filter monitor p1, service desk queue audit p2 | Filter clean up |
| Filter Catalog for Find, Audit & Clean Up Filters (Medeu IT) | "Find, audit, and optimize Jira filters with advanced search..." | JQL filter gap p2, filter audit p1, saved filter monitor p2 | Filter clean up |
| Filter Hygiene (ArdSaor) | "Find saved-filter cleanup needs, check supported dependencie..." | filter audit p1, saved filter monitor p3 | Filter clean up |
| Advanced Filter Manager for Jira (NebulApp) | "Bulk Jira filter management: tag, reassign owners and safely..." | JQL filter gap p3, filter audit p2, saved filter monitor p2 | Filter management |
| Filter History for Jira (srcplugins) | "Version history for your Jira saved filters" | filter audit p3, saved filter monitor p3 | Shows past versions of a filter |
| DriftGuard (ArdSaor) | "Catch risky Jira board and saved-filter changes before teams..." | saved filter monitor p1 | Warns when a board or filter changes |
| ComponentCoverage (TechnofyStore) | "Find configured components without an explicit lead..." | queue coverage p1 | Components with no lead, not tickets |
| QueuePressure (TechnofyStore) | "Compare native service queue volumes and flag queues above a..." | saved filter monitor p3 | Queue volume |
| Lineup; Queues for Jira & JSM; Advanced Queues (Pro, Lite); My Team Tickets Queue; Queue Aging Heatmap; Queuewell | Queue views across projects or teams | unassigned tickets queue, tickets not in any queue, service desk queue audit | Show queues; none says it finds tickets in no queue |
| Rule Kit, CogniRunner, Expression Validators and other validator tiles | Workflow transition validators | JQL validator p1 to p3 | Block a transition; not about queues |

## Queue Coverage for JSM, listing read in full

Its "Key highlights" say: "Find active service requests outside your selected operational queues". "Choose 1–10
queues and active status categories. Compare up to 200 visible requests using your current Jira permissions;
incomplete reads cannot prove absence." It also keeps exclusions with a reason and expiry, optional history for
30 days, and a CSV export. The highlights name no rule repair, no test of a repair, and no prediction for
requests not made yet. It works on service desk queues, not on saved filters in a software project.

## Result

In the 432 tiles read, no app says it builds a repaired rule, tests that rule on the same tickets, or predicts
where tickets not made yet will land. One app, Queue Coverage for JSM, finds requests in no queue, on service
desks only. This is a hand search of the first 3 pages only. It is not proof that no such app exists.
