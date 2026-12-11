# In Good Order: what a check costs

A GB second is memory used times seconds run. Measured on our development site, our own testing, not customers.

| What | Measure | How |
| --- | --- | --- |
| A check of the six file starter request, in a queued run with no call from us | 4,511 ms at 1,024 MB, about 4.5 GB seconds; tested under 55 seconds after the files arrived | the app's own self check inside Forge |
| The function that queues a check when a file arrives | 0.576 GB seconds a run at 1,024 MB (23 runs), 0.117 at 256 MB (20 runs) | Forge's own metrics for this app, the same 24 files each time, 10 December 2026 (UTC) |
| Opening the Documents panel after the server time is used up | about 0.3 GB seconds, an estimate | timed storage calls; the limit cannot be forced on a test site |

Price: 200,000 GB seconds a month free for each app, then $0.000025 each (developer.atlassian.com/platform/forge/forge-platform-pricing/, read 9 December 2026).

So 400 sites at their full 500 cost nothing (400 x 500 = 200,000), and each full site after that costs about $0.0125 a month (500 x $0.000025). "About", because a refused call and an open after the limit still run for a moment.
