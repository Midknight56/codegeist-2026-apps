---
name: check-two-queue-rules
description: Check that every ticket in a scope reaches exactly one of two queues, and name the tickets that reach neither or both.
allowed-tools: queue-check list-saved-checks run-saved-check
---

# Check two queue rules

1. Ask for the scope (a project or sprint, as JQL) and the two queue rules, or the two saved filter ids. With none, run `queue-check` with no input: it uses the public XWiki 16.10.0 release that ships with the app (90 fixed tickets), with the example rules of the first screen. Say so.
2. Report the action's `line` word for word, then `missingKeys` and `countedTwiceKeys`.
3. Remember that a rule with `!=` or `NOT` never matches a ticket whose field is empty. That is the usual reason a ticket reaches neither queue.
4. To see whether an old problem came back, use `list-saved-checks`, then `run-saved-check` with the check's name. A check fails by ticket key.
5. Never count, add or round a number yourself. Never change a filter or a queue. To repair a rule, send the person to Between Queues, Preview the repair.
