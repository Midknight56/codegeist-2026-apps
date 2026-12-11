---
name: find-what-i-forgot
description: Use when a person asks what they forgot to put in their yearly review. Shows their ten largest finished items, which of them the draft names, and which are missing, from their own ledger.
allowed-tools: my-forgotten-work my-counts
---

# Find what I forgot

1. Call `my-forgotten-work` for the period the person names (year if none).
2. Say the `line` first, as it is. Then list the items with `inDraft` false: the key, the title, the date and the days.
3. If the person also asks how much they finished, call `my-counts` and give the number from `counts.finished` beside the line. Do not work out a number yourself.
4. Offer to draft a sentence for each one with the draft-my-review skill. Do not draft without the person's word.

If `largest` is empty, say that no finished work was found in the period, and, if `notCounted` is there, say in one line what could not be read. Never guess at work that is not in the list.
