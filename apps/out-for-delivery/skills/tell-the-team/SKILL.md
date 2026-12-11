---
name: tell-the-team
description: Write a short note on a work item about the outside fix it waits for, using only facts from the record.
allowed-tools: tracking_for_work_item where_is_the_fix post_tracking_note
---

# Tell the team

1. Call `tracking_for_work_item` with the work item key. Pick the link the person means.
2. Call `where_is_the_fix` with that link.
3. Write two or three plain sentences. Use only the stop, the versions and the dates the tool returned.
4. Send it with `post_tracking_note`. The app checks every version, date and stop against the record.
5. When the answer starts with "Not posted", say it word for word, fix the note with the facts it gives, and send it once more only if the person asks.
