---
name: track-a-fix
description: Find where an outside fix is now and track it on a work item, so the work item wakes when the fix can be installed.
allowed-tools: where_is_the_fix start_tracking tracking_for_work_item
---

# Track a fix

1. Call `where_is_the_fix` with the link. Give the stop and the four dates as they are. Say "not yet" for a stop with no date.
2. If the person names a work item, call `tracking_for_work_item` first. If it already tracks the link, say so and stop.
3. Call `start_tracking` only when the person asks to track it. Pass the work item key and the link. Pass `wakeAt` only if they name a stop: fixed, released or registry.
4. When the answer starts with "Not tracked", say it word for word. Do not try another way.
5. Never say a fix is released or installable unless `where_is_the_fix` said so.
