# Loan Home: what a month costs

Read on 10 December 2026 (UTC) from Forge's own metrics for this app (`ecosystem.forgeMetrics`, time taken by each function), for 3 December 1:41 AM to 10 December 1:41 AM UTC. Each figure uses the middle of its time bucket. This is our own testing, not customers. A month is the seven days times 30 over 7. The app runs at 256 MB, and a GB second is memory used times seconds run.

| What | GB seconds | Share of one site's 500 |
| --- | --- | --- |
| Live copy, seven days | 28 | |
| Live copy, a month at that rate | about 120 | 24% |
| Development copy, seven days | 22 | |
| Daily dates run, one site, a month | about 6 | 1% |
| Weekly removal of closed accounts, one site, a month | about 2 | under 1% |

Price: 200,000 GB seconds a month free for each app, then $0.000025 each (developer.atlassian.com/platform/forge/forge-platform-pricing/, read 9 December 2026).

So 400 sites at their full 500 cost nothing (400 x 500 = 200,000), and each full site after that costs about $0.0125 a month (500 x $0.000025). "About", because a site can go a little over 500: past the limit a screen still opens and its time is counted, and the weekly removal of closed accounts never stops.
