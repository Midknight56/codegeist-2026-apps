// The month's fair use of one site, used by the screens (index.js) and by the chat actions (server/rovo-forge.ts).
// $0: Forge gives an app 200,000 GB seconds a month free, then $0.000025 each, paid by us (forge-platform-pricing,
// updated 17 Nov 2026). 400 sites can each use all 500 inside the free amount. Each full site past that costs
// 500 x $0.000025 = $0.0125 a month.
import { kvs } from '@forge/kvs';
import { createMeter, gbSeconds } from '@cg/kit';

export const FAIR_USE_GB_SECONDS = 500;
export const FAIR_USE_MESSAGE = 'Monthly fair use reached. The app works again next month.';
const MEMORY_MB = 256; // manifest.yml, app.runtime.memoryMB

const meter = createMeter(
  { get: async (k) => kvs.get(k), set: async (k, v) => { await kvs.set(k, v); } },
  { gbSecondsPerMonth: FAIR_USE_GB_SECONDS },
);
export const fairUse = () => meter.check();
export const charge = (since) => meter.charge(gbSeconds(MEMORY_MB, Date.now() - since), 0).catch(() => {});
