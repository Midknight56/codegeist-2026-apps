// The monthly cap of fair use, in GB seconds: 500 on every install. A variable (FAIR_USE_GB_SECONDS) set on a development install may raise it to 2,000 at most,
// so one big starter project can be counted there without the cap that protects a judge's allowance being touched. Production sets no variable.
// $0: Forge gives an app 200,000 GB seconds a month free, then $0.000025 each, paid by us (forge-platform-pricing,
// updated 17 Nov 2026). 400 sites can each use all 500 inside the free amount. Each full site past that costs
// 500 x $0.000025 = $0.0125 a month.
export const FAIR_USE_MESSAGE = 'Monthly fair use reached. The app works again next month.';
export const FAIR_USE_DEFAULT = 500;
export const FAIR_USE_CEILING = 2000;
export function fairUseCap(setting: string | undefined): number {
  const n = Number(setting);
  if (!setting || !Number.isFinite(n) || n <= 0) return FAIR_USE_DEFAULT;
  return Math.min(Math.max(n, FAIR_USE_DEFAULT), FAIR_USE_CEILING);
}
