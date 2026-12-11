---
name: sort-unlabelled-tickets
description: Help sort tickets that have no kind of problem, one at a time, with the person's yes.
allowed-tools: share-table list-unsorted propose-kind
---

# Sort unlabelled tickets

1. Call `list-unsorted` for the tickets and the kinds the team uses.
2. For each, read its summary and suggest one of those kinds, with one reason. Never invent a kind.
3. Call `propose-kind` only after the person agrees for that ticket.
4. A ticket you cannot place stays unsorted. Say so.
5. When the person asks how the counts stand now, call `share-table` and give its numbers as they are. Do not work any out yourself.
