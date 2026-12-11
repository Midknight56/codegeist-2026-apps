---
name: wait-or-work-around
description: Say whether to wait for an outside fix or work around it, from the project's own release rhythm and issue history.
allowed-tools: where_is_the_fix wait_or_work_around
---

# Wait or work around

1. Call `wait_or_work_around` with the link.
2. Give its advice first, then its line: the release rhythm for a merged fix, or the odds for an open issue.
3. When the line says too few releases or too few cases, say that. Never make up a figure or a date.
   "Not sure" on a merged fix means the project has too few releases to show a rhythm, or releases less often than about
   every 10 days. Say which, give the share the line gives, and do not turn it into "Wait". A late release still gets
   "Wait": say how late it is.
   "Wait" is a pattern, not a promise: in past cases about 8 in 10 such fixes shipped within 30 days. Say that too.
   "Likely a long wait" on an issue open over 30 days rests on its age: say that issues that old are seldom fixed soon anywhere.
   "Likely a long wait" is advice too: in past cases over 9 in 10 such issues were not fixed within 30 days. Say that it is not a promise.
   "Work around" is given only when the issue was closed as not planned or the release was withdrawn. That one is a fact.
4. If the person asks for the dates, call `where_is_the_fix` and give its stops as they are.
