# Marketplace hand search, 8 more search words aimed at the prediction (10 Dec 2026)

Read by the lead in a browser on marketplace.atlassian.com, about 4:05 PM to 4:25 PM Jamaica time (UTC-5), with the
filters Jira and Cloud. The site's robots.txt does not block /search (read again at 4:00 PM). It blocks /rest/, and
we did not use it. The cards were read on screen. A short script in the open page listed each card's name, maker and one-line summary
so the lead could read them; that list was deleted the same hour and is not kept, because Atlassian's Marketplace
terms 6.3 forbid bulk collection. Only the rows below were kept.

The earlier searches looked for apps that find tickets in no queue. These 8 search words look for the parts no named
tool does: testing two rules against each other, kinds of ticket not made yet, and a rule tested before it is used.

Search words: `filter overlap`, `queue overlap`, `JQL test`, `JQL simulator`, `filter coverage`, `JQL analyzer`,
`ticket routing rules`, `issues missing from filter`.

Pages read: pages 1, 2 and 3 of each word (URL parameter pageNumber), 18 cards a page: 24 pages, 432 cards, 306
different apps. Totals the site showed: "437 matches" for `queue overlap`, "over 1,000 matches" for the other 7.
The site sorts by relevance, so later pages were not read.

Full listings read (Overview tab, Cloud): JQL Contract Tests for Jira, Queue Router for JSM, RoutingDrift.
For the other 303 apps only the card was read, so an app whose card hides such a feature could be missed.

## Apps close to Between Queues

| App (maker) | What it does, from its listing or card | What it does not do that Between Queues does |
| --- | --- | --- |
| JQL Contract Tests for Jira (ProfitSignal Labs), listing read | You list up to 50 issue keys that one saved filter must include or exclude, with an optional exact count, and check the filter or a candidate query by hand. Its listing says "No scheduled monitoring, alerts, Jira writes, AI" | It checks one filter against tickets that already exist and that you name. It does not read two queues together, cannot name a ticket that does not exist yet, does not build a repair, and does not watch a filter |
| Queue Coverage for JSM (ProfitSignal Labs), listing read in the earlier search | Finds open service requests in none of the queues you pick | Service desks only; finds today's requests, not kinds of request not made yet; no repair tested first |
| Queue Router for JSM (RiverHub), listing read | An ordered list of routing rules on request type, a portal field or priority, which set the assignee and priority; a preview and a dry run show which requests a rule would match | It sets fields on requests. It does not read queue rules, and it does not say which requests no queue shows |
| RoutingDrift (TechnofyStore), listing read | Lists open requests whose label does not match the expected component | One fixed check, label against component; not queue rules |
| DriftGuard (ArdSaor), card | Warns when a board or saved filter changes | Shows the change, not which tickets the changed rule now loses |
| ChangeOverlap, ComponentCoverage (TechnofyStore), cards | Change requests on the same day; components with no lead | Not queue rules |
| Ticket Routing, Easy Routing, Handoff, cards | Assign new tickets to people | Not queue rules |
| Test management apps (Xray, Zephyr, qTest and about 30 more), cards | Software test cases | Not about Jira filters |

## What none of the 306 cards or the 3 listings says

None says it reads two or more queue rules together, names a kind of ticket not made yet that reaches no queue, or
builds a repaired rule and tests it on the same tickets before it is used. The closest, JQL Contract Tests for Jira,
tests one filter against tickets you name.

## Both searches together

With the search of 11:55 AM (8 words, pages 1 to 3, `marketplace-hand-search-3-pages-2026-12-10.md`): 16 search
words, 48 pages, 864 cards with repeats. This is not proof that no such app exists: we read the first 3 pages of each
word and the cards, not every listing.
