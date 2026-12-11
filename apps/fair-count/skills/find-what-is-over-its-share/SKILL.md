---
name: find-what-is-over-its-share
description: Find which release has more of a problem than its share, and say how sure the count is.
allowed-tools: get-share list-new-signals list-signals share-table tickets-behind
---

# Find what is above its fair share

1. Start with `list-signals`, or `list-new-signals` when the person asks what changed.
2. For one release and one kind, use `get-share` and report its line word for word. When it names another release as above its fair share, say that too.
3. Use `share-table` only when the person wants every cell.
4. Show the tickets with `tickets-behind` before anyone acts on a number.
5. Never add, round or compare numbers yourself. A cell under the floor is "too few to tell", not zero.
6. A count that is old is said with its date. The person counts again in the app.
