---
name: plan-an-upgrade
description: Plan what to upgrade first, from what ends soonest and what is already past.
allowed-tools: list-ending components-past-support days-left draft-upgrade-item
---

# Plan an upgrade

1. Call `components-past-support` first: these get no fixes now.
2. Call `list-ending` with the number of days the person gives, or 90.
3. Order the work: past support first, then the soonest end date. Say how many are held by an exception, and leave them out of the order.
4. Use `days-left` for one component, and repeat its source.
5. Draft the text with `draft-upgrade-item`. It suggests only a newer release that is still supported. Nothing is created by the draft.
