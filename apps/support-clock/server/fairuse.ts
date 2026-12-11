// The month's fair use of one site.
// $0: Forge gives an app 200,000 GB seconds a month free, then $0.000025 each, paid by us (forge-platform-pricing,
// updated 17 Nov 2026). 400 sites can each use all 500 inside the free amount. Each full site past that costs
// 500 x $0.000025 = $0.0125 a month.
// The weekly privacy step runs past the cap too: about 2 GB seconds a month on a site, under $0.0001 past the free amount.
export const FAIR_USE_GB_SECONDS = 500;
export const FAIR_USE_MESSAGE = 'Monthly fair use reached. The app works again next month.';
