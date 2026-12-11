export interface MeterStore {
  get(key: string): Promise<number | undefined>;
  set(key: string, v: number): Promise<void>;
  /**
   * Optional: set and return the value that was there just before. With it, a charge that wrote over another charge
   * made at the same moment sees it and adds the lost amount back, so no charge is lost (rule 94).
   */
  swap?(key: string, v: number): Promise<number | undefined>;
}

export interface MeterCaps {
  gbSecondsPerMonth: number;
  runsPerMonth?: number;
}

const DEFAULT_GB_SECONDS_PER_MONTH = 500;

export function monthKey(d: Date): string {
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function gbSeconds(memoryMb: number, ms: number): number {
  return (memoryMb / 1024) * (ms / 1000);
}

export function createMeter(
  store: MeterStore,
  caps: MeterCaps = { gbSecondsPerMonth: DEFAULT_GB_SECONDS_PER_MONTH },
  now: () => Date = () => new Date(),
): {
  charge(gbSeconds: number, runs?: number): Promise<void>;
  check(): Promise<{
    ok: boolean;
    usedGbSeconds: number;
    usedRuns: number;
    caps: MeterCaps;
    month: string;
  }>;
} {
  const resolvedCaps: MeterCaps = {
    gbSecondsPerMonth: caps.gbSecondsPerMonth ?? DEFAULT_GB_SECONDS_PER_MONTH,
    ...(caps.runsPerMonth !== undefined ? { runsPerMonth: caps.runsPerMonth } : {}),
  };

  function keys(month: string): { gbKey: string; runsKey: string } {
    return {
      gbKey: `meter:${month}:gbSeconds`,
      runsKey: `meter:${month}:runs`,
    };
  }

  async function add(key: string, amount: number): Promise<void> {
    if (!store.swap) {
      const prev = (await store.get(key)) ?? 0;
      await store.set(key, prev + amount);
      return;
    }
    // What our write erased (the value just before it, less what we read) is added back, until nothing was erased.
    let delta = amount;
    for (let i = 0; i < 20 && delta !== 0; i++) {
      const read = (await store.get(key)) ?? 0;
      const before = (await store.swap(key, read + delta)) ?? 0;
      delta = before - read;
    }
  }

  return {
    async charge(amountGbSeconds: number, runs = 1): Promise<void> {
      const month = monthKey(now());
      const { gbKey, runsKey } = keys(month);

      await add(gbKey, amountGbSeconds);
      if (runs !== 0) await add(runsKey, runs);
    },

    async check(): Promise<{
      ok: boolean;
      usedGbSeconds: number;
      usedRuns: number;
      caps: MeterCaps;
      month: string;
    }> {
      const month = monthKey(now());
      const { gbKey, runsKey } = keys(month);

      const usedGbSeconds = (await store.get(gbKey)) ?? 0;
      const usedRuns = (await store.get(runsKey)) ?? 0;

      const underGb = usedGbSeconds < resolvedCaps.gbSecondsPerMonth;
      const underRuns =
        resolvedCaps.runsPerMonth === undefined || usedRuns < resolvedCaps.runsPerMonth;

      return {
        ok: underGb && underRuns,
        usedGbSeconds,
        usedRuns,
        caps: resolvedCaps,
        month,
      };
    },
  };
}
