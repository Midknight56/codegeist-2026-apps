// The month's fair use of one site.
// $0: Forge gives an app 200,000 GB seconds a month free, then $0.000025 each, paid by us (forge-platform-pricing,
// updated 17 Nov 2026). 400 sites can each use all 500 inside the free amount. Each full site past that costs
// 500 x $0.000025 = $0.0125 a month.
// The weekly privacy step runs past the cap too: about 3 GB seconds a month on a site (taken as 1.5 seconds a run; no run
// was seen in the metrics yet), under $0.0001 past the free amount.
export const FAIR_USE_GB_SECONDS = 500;
export const FAIR_USE_CHECKS = 200;
export const FAIR_USE_MESSAGE = 'Monthly fair use reached. You can still approve or refuse. New checks wait until next month.';
// The workflow rule is a Jira expression: Jira runs it, it costs nothing, and it cannot see this cap. So the way to a
// decision stays open: past the cap a version somebody asked for is still checked, this many times a month at most.
// 20 checks of about 2 seconds at 512 MB is about 20 GB seconds more.
export const REQUEST_CHECKS_PAST_CAP = 20;
