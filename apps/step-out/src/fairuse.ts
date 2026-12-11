// The monthly use of one site. A free site must never cost money, so the server counts every call and stops at the cap.
import { kvs } from '@forge/kvs';
import { createMeter, gbSeconds } from '@cg/kit';

/** manifest.yml, app.runtime.memoryMB. */
const MEMORY_MB = 256;

/**
 * GB seconds (memory in GB x running seconds) one site may use in a calendar month.
 * The sum: Forge gives each app 200,000 GB seconds free a month, all sites together, then $0.000025 each
 * (developer.atlassian.com/platform/forge/forge-platform-pricing/, updated 17 Nov 2026).
 * 200,000 / 500 = 400 sites can use their whole cap for $0. Each site past that costs at most 500 x $0.000025 = $0.0125 a month.
 */
export const CAP_GB_SECONDS = 500;
/** Automatic checks stop here, so a person's screens and the workflow rule keep working to the cap. */
export const BACKGROUND_CAP_GB_SECONDS = 400;
export const FAIR_USE_REACHED = 'This site reached its monthly fair use. Step Out starts again next month.';

const meter = createMeter(
  {
    get: async (key) => (await kvs.get(key)) as number | undefined,
    set: async (key, value) => { await kvs.set(key, value); },
  },
  { gbSecondsPerMonth: CAP_GB_SECONDS },
);

/** A count that cannot be read lets the call run: a fault of ours never shuts a team out. */
export async function fairUseLeft(limit = CAP_GB_SECONDS): Promise<boolean> {
  try {
    return (await meter.check()).usedGbSeconds < limit;
  } catch {
    console.log('STEPOUT fair use: the count could not be read, the call runs');
    return true;
  }
}

/** Runs the work and adds its time to the month, also when it fails. */
export async function charged<T>(work: () => Promise<T>): Promise<T> {
  const start = Date.now();
  try {
    return await work();
  } finally {
    await meter.charge(gbSeconds(MEMORY_MB, Date.now() - start)).catch(() => console.log('STEPOUT fair use: a call was not counted'));
  }
}
