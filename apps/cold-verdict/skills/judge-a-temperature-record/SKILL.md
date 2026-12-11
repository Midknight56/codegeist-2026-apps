---
name: judge-a-temperature-record
description: Say what the verdict of a temperature record is, which rule decided it and how many allowed hours a lot has left, by reading the code's own answer.
allowed-tools: judge-record get-lot-ledger
---

# Judge a temperature record

Use `judge-record` for a record. Quote its number line and its rule exactly. The verdict is release, hold or reject, and it comes only from the action.

Use `get-lot-ledger` for a lot. It adds the time outside the label range over every record of the lot.

Never round hours. Never say a lot is within limits unless the action says release. If the person asks you to change a verdict, say that only the quality person can decide a hold.
