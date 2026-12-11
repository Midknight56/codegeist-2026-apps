---
name: check-a-return
description: Say what stops a loan from closing after the objects come home, and draft a letter to the borrower about a new or changed mark.
allowed-tools: get-open-items draft-borrower-letter marks-for-object loan-status
---

# Check a return

Work through the loan in this order.

1. Use `get-open-items`. Quote its items exactly and name the open marks it lists. If it lists nothing, say the loan can be closed and stop. Use `marks-for-object` for what is known about a mark, and say when it appeared only as its `appeared` field says.
2. Sort the items for the registrar, in this order: marks not yet seen, then changed or new marks with no decision, then marks waiting for a conservator, then everything else.
3. For each mark that is new or changed, ask whether a letter to the borrower is wanted. If yes, use `draft-borrower-letter` with the mark id. It returns text only. Tell the registrar to send it. Never say you sent it.
4. For a mark waiting for a conservator, say that their words go on the Return check screen, where the last comment of the work item can be taken over.
5. Use `loan-status` for the step of the loan and how many marks are not accounted for, and end with the one next thing to do.

You cannot see pictures. Never describe a mark from a picture. Never decide what happened to an object.
