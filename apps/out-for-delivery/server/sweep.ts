// The hourly sweep, with its ports injected so it can be tested without Forge (rules 93 and 94, SWEEP-COST.md).
// 0 trackers: one storage read and out. Past the cap: the tracker list, one meter read, the banner, and out.
// Otherwise the run is charged to the site's monthly meter, the records are read together, due reads go to the queue
// at once, and reads due within 15 minutes go with a delay, so the 5 minute reads for 2 hours after a release go on
// although the sweep runs only once an hour.
// Rule 94: each queued check has 7.5 GB s set aside on the meter when it is queued (the most one check can cost: its
// 30 second time limit at 256 MB), so the queue never holds more work than the meter has left. The check reads the
// meter itself before any outside call, and is charged what it really cost.
import { gbSeconds } from '@cg/kit';
import { planChecks, delayFor, type Route, type Tracker } from '@cg/engine-out-for-delivery';

/** Reads due within this time are queued with a delay. Forge allows at most 900 seconds. */
export const SOON_MS = 15 * 60_000;
/** check-fn's time limit (manifest.yml, timeoutSeconds). */
export const CHECK_LIMIT_SECONDS = 30;
export const MEMORY_MB = 256;
/** The most one check can cost, set aside on the meter when it is queued. */
export const CHECK_RESERVE_GBS = gbSeconds(MEMORY_MB, CHECK_LIMIT_SECONDS * 1000);

export interface MeterReading { ok: boolean; usedGbSeconds: number; caps: { gbSecondsPerMonth: number } }
export interface QueuedCheck { key: string; delaySeconds: number; reserved: number }

export interface SweepDeps {
  targets(): Promise<string[]>;
  loadRecord(key: string): Promise<{ route: Route; nextAt: string | null } | null>;
  meter: { check(): Promise<MeterReading>; charge(gbSeconds: number, runs?: number): Promise<void> };
  setBanner(banner: string): Promise<void>;
  /** The time a delayed read of `key` was last queued for, so it is not queued twice. */
  queuedAt(key: string): Promise<string | null>;
  markQueued(key: string, at: string): Promise<void>;
  push(events: QueuedCheck[]): Promise<void>;
  now(): Date;
  ms(): number;
  memoryMb: number;
  maxPerRun: number;
  log(line: string): void;
}

/** How many checks the meter has room for, at the reserve each. */
const roomFor = (m: MeterReading) => Math.max(0, Math.floor((m.caps.gbSecondsPerMonth - m.usedGbSeconds) / CHECK_RESERVE_GBS));

export async function runSweep(d: SweepDeps): Promise<void> {
  const keys = await d.targets();
  if (!keys.length) return;
  const t0 = d.ms();
  try {
    const used = await d.meter.check();
    const room = used.ok ? roomFor(used) : 0;
    if (!room) {
      const plan = planChecks([], new Map(), d.now(), { meterOk: false, maxPerRun: 0 });
      await d.setBanner(plan.banner ?? '');
      d.log(`sweep: past the cap, 0 queued, of ${keys.length}`);
      return;
    }
    const loaded = await Promise.all(keys.map(async (k) => [k, await d.loadRecord(k)] as const));
    const routes = new Map<string, { route: Route; nextAt: string | null }>();
    for (const [k, r] of loaded) if (r) routes.set(k, { route: r.route, nextAt: r.nextAt });
    const plan = planChecks(keys.map((key) => ({ key }) as Tracker), routes, d.now(), { meterOk: true, maxPerRun: Math.min(d.maxPerRun, room), soonMs: SOON_MS });
    await d.setBanner(plan.banner ?? '');
    const soon = [];
    for (const s of plan.soon) if ((await d.queuedAt(s.key)) !== s.at) soon.push(s);
    const events: QueuedCheck[] = [
      ...plan.checks.map((key) => ({ key, delaySeconds: 0, reserved: CHECK_RESERVE_GBS })),
      ...soon.map((s) => ({ key: s.key, delaySeconds: s.delaySeconds, reserved: CHECK_RESERVE_GBS })),
    ];
    if (events.length) {
      await d.meter.charge(events.length * CHECK_RESERVE_GBS, 0);
      await d.push(events);
    }
    for (const s of soon) await d.markQueued(s.key, s.at);
    d.log(`sweep: ${plan.checks.length} due, ${soon.length} soon, of ${keys.length}`);
  } finally {
    await d.meter.charge(gbSeconds(d.memoryMb, d.ms() - t0), 1).catch(() => {});
  }
}

/** After a check: if the next read is due within 15 minutes and the meter has room, queue it with that delay. */
export async function chainNext(d: SweepDeps, key: string): Promise<void> {
  const r = await d.loadRecord(key);
  if (!r?.nextAt) return;
  const at = Date.parse(r.nextAt);
  if (at - d.now().getTime() >= SOON_MS) return;
  const used = await d.meter.check();
  if (!used.ok || !roomFor(used)) return;
  if ((await d.queuedAt(key)) === r.nextAt) return;
  await d.meter.charge(CHECK_RESERVE_GBS, 0);
  await d.push([{ key, delaySeconds: delayFor(at, d.now()), reserved: CHECK_RESERVE_GBS }]);
  await d.markQueued(key, r.nextAt);
}

/**
 * One queued check. It reads the meter before any outside call: past the cap (not counting what was set aside for
 * this check) it gives the reserve back and stops. Otherwise it runs and is charged its real cost less the reserve.
 */
export async function runCheck(d: SweepDeps, body: { key: string; reserved?: number }, check: (key: string) => Promise<void>): Promise<'ran' | 'turned away'> {
  const reserved = Number(body.reserved ?? 0) || 0;
  const used = await d.meter.check();
  if (used.usedGbSeconds - reserved >= used.caps.gbSecondsPerMonth) {
    if (reserved) await d.meter.charge(-reserved, 0).catch(() => {});
    d.log(`check ${body.key}: past the cap, not read`);
    return 'turned away';
  }
  const t0 = d.ms();
  try {
    await check(body.key);
  } finally {
    await d.meter.charge(gbSeconds(d.memoryMb, d.ms() - t0) - reserved, 1).catch(() => {});
  }
  return 'ran';
}
