// The monthly use of one site: counting, stopping, and letting a request move while the app is stopped.
import { gbSeconds } from '@cg/kit';
import { PAUSED_PROP } from './fair-use';
import * as jira from './jira';
import { FUNCTION_MEMORY_MB, meter } from './store';

/** Runs and counts the time of one call. Checked files are counted apart, where they are checked. */
export async function counted<R>(fn: () => Promise<R>, memoryMB: number = FUNCTION_MEMORY_MB): Promise<R> {
  const t0 = Date.now();
  try { return await fn(); } finally { await meter.charge(gbSeconds(memoryMB, Date.now() - t0), 0); }
}

/** True once the server time of the month is spent. Then nothing is read from Jira. */
export async function spent(): Promise<boolean> {
  const m = await meter.check();
  return m.usedGbSeconds >= m.caps.gbSecondsPerMonth;
}

/**
 * The app could not check this request, so the app's own workflow rule must not hold a person back: the request is marked
 * until the month ends. One write, one log line.
 */
export async function letItMove(keyOrId: string): Promise<void> {
  if (!/^([A-Z][A-Z0-9_]+-\d+|\d{1,12})$/.test(keyOrId)) return;
  const now = new Date();
  const until = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
  try {
    await jira.withApp(() => jira.setProperty(keyOrId, PAUSED_PROP, { until }));
    console.log(`IGGO fair use: request ${keyOrId} may move without the check until ${until}`);
  } catch (e) {
    console.log(`IGGO fair use: request ${keyOrId} could not be marked: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
  }
}
