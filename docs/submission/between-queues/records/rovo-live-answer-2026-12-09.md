# A live answer from the Between Queues agent in Rovo

Development site one-atlas-jxyk.atlassian.net, 9 Dec 2026, about 19:02 UTC. Rovo chat, agent "Between Queues" picked from the agent list. The picture, `rovo-live-answer-2026-12-09.png`, sits beside this file in the code repository; it was taken from the chat panel right after the answer.

The agent answers through the app's own actions, `list-saved-checks` (savedChecksFn) and `run-saved-check` (runSavedFn), in `apps/between-queues/manifest.yml`. The same actions are the app's MCP tools (`rovo:mcp`, key between-queues-mcp). Rovo's chat does not show which calls it made; the answer holds the app's own lines in quotes.

## Question

Run my saved checks

## Answer, as Rovo showed it

I have run your saved checks. Here are the results:

**project = BQL split**

Result: Failed.

* Line: "Failed. BQL-5 is in neither queue, it should be in the second queue. BQL-3 is in neither queue, it should be in the second queue. BQL-2 is in neither queue, it should be in the second queue. BQL-1 is in neither queue, it should be in the second queue."
* Tickets in neither queue: BQL-5, BQL-3, BQL-2, BQL-1.
* Tickets in both queues: None.

**The sample project BQ split**

Result: Not read.

* Reason: "Not run to the end. A saved filter of this check is gone, so its queue could not be read. Filter 10315 is gone, or you cannot see it. No result is given until every ticket is read."

To repair a rule, please open Between Queues and use Preview the repair.

## What it shows

* The BQL check fails on the same 4 tickets as live still 24 and the scheduled watch runs that day from 17:56 UTC (BQL-1, BQL-2, BQL-3, BQL-5).
* The second check reads a saved filter that no longer exists on the site. The agent gives no count for it and says why, the same rule as the page (still 26).
* The words in quotes are the app's own lines. Rovo writes the rest around them.
* The app's words for a check it cannot finish changed later on 9 Dec 2026. This answer, at about 19:02 UTC, says "Not run to the end."; the current build says "Not counted to the end." (still 26). The rule is the same: no count until every ticket is read.
