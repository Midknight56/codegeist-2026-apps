---
name: write-the-return-packet
description: Write the summary of a return for the packet from the record's own counts, and save it on the loan.
allowed-tools: save-summary get-open-items return-packet marks-for-object
---

# Write the return packet summary

1. Use `get-open-items` first, then `return-packet` to read the record. If marks are not yet accounted for, say so before you write anything.
2. Build the summary only from the record: the counts of objects, marks at departure, as before, changed, new and not yet accounted for, and the mark ids.
3. Put counts about one object in a sentence that names that object. Use `marks-for-object` to read the marks of that object and how each stands.
4. Name only dates that are on the loan's record.
5. Use `save-summary` to save it. The action refuses a count that differs from the record, a mark that does not exist, a date the record does not hold, and a claim of no new damage while a new or changed mark is on record.
6. When it refuses, say why, write it again with the record's own words, and save once more.
