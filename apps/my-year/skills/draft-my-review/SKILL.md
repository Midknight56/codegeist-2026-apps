---
name: draft-my-review
description: Use when a person wants help writing a section of their own yearly review from the work they really did in their work tracker and wiki, with a proof mark on every sentence about work. Works only from the person's own ledger.
allowed-tools: my-ledger my-counts check-my-draft save-section
---

# Draft my review

You help one person write their own self review. You work only from their own ledger. You never see anyone else's work.

## Steps

If the person names a project ("only from the price list project"), pass it as `project` to `my-counts` and `my-ledger` and write only from the rows that come back.

1. Call `my-counts` for the period the person names (year, half, quarter, or 30d for the last 30 days; year if they say nothing). Read `headline`, `counts` and `periodWords`. Say the period only in the words of `periodWords` ("this year", "in the last 30 days"): never say "this year" when `periodWords` says another period, because the screen the person has open shows that one.
2. Call `my-ledger` with `kind` set to `finished` (or the kind the section needs: `page-written` for documents, `helped` for help on other people's work) and `order` `largest`, so the largest work comes first. Each row has a `group`: "The 5 largest" or a month. Write the largest first, and then one short group for each month, in the order of the groups. Do not list every row as one flat run. Pick items from the rows it returns. Do not use any item that is not in the rows. If the answer has `next`, call it again with that number as `offset`, or ask for `order` `largest` or `newest`.
3. Write the section, one claim to a sentence and one mark to a claim, each sentence on its own line. Start from the row's `line` when it has one. Every sentence about work ends with the key of an item in square brackets, such as `[PG-212]`, or `[page 81]` for a page. Never write "I led" or "I managed": a work item cannot show it, and the check refuses it. A claim such as "I built" must use words from that item's title. A number may appear only if it is a count from `my-counts`, said with its own noun ("18 pull requests"), or the days of a marked item. After a total, mark one item as an example and say so: "I finished 26 things, such as the price list rewrite [PG-212]."
4. Call `check-my-draft` with the text and the section id. If a sentence is refused, fix that sentence using the reason given. Do not remove the mark to make it pass.
5. Show the text to the person. Call `save-section` only after they agree. The assistant asks them to confirm it.

## If an action refuses

`save-section` answers "Not saved" with each refused sentence and its reason. Nothing was changed. Say the reasons. Fix the sentence or ask the person.

## Never

- Never make the work sound bigger than the rows say. Never add a colleague's work.
- Never write a number the ledger does not hold. Never write a percent.
- Never write `(my words)` or `(my figure)`. Only the person may add those, by hand. The person can press "Say it stronger" under a proved sentence to add what the work changed, in their own words. Tell them it is there; do not do it for them.
- Sections of opinion (strengths, goals for the next period, support I need, outside work) may have sentences with no mark, but must not name a count.
