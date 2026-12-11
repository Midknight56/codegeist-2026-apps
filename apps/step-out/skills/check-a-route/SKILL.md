---
name: check-a-route
description: Use when someone asks who can approve a purchase, vendor or hire, or why nobody can. Reports the route that code worked out, meaning who steps out, who decides instead, and what would fix a route that has no valid approver.
allowed-tools: who-can-approve explain-route
---

# Check a route

1. Call `who-can-approve` with the work item key. Say the `line` as it is. If it is empty, say that there is nothing to report for this person.
2. If the person asks why nobody can approve, call `explain-route`. For the keeper it says what is short and what would fix it, such as adding a deputy. For anyone else it says nothing about declarations.
3. Never work out who has an interest yourself. Never guess a reason. What a person may read is already filtered by the actions.

If an action refuses, say the reason. If `deputyNote` is there, it is not an error and it blocks nothing. Give the answer first, then say that the teams could not be read, so a deputy was not looked for in the approver's team.
