const DEFAULT_GB_SECONDS_PER_MONTH = 500;
export function monthKey(d) {
    const year = d.getUTCFullYear();
    const month = String(d.getUTCMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
}
export function gbSeconds(memoryMb, ms) {
    return (memoryMb / 1024) * (ms / 1000);
}
export function createMeter(store, caps = { gbSecondsPerMonth: DEFAULT_GB_SECONDS_PER_MONTH }, now = () => new Date()) {
    const resolvedCaps = {
        gbSecondsPerMonth: caps.gbSecondsPerMonth ?? DEFAULT_GB_SECONDS_PER_MONTH,
        ...(caps.runsPerMonth !== undefined ? { runsPerMonth: caps.runsPerMonth } : {}),
    };
    function keys(month) {
        return {
            gbKey: `meter:${month}:gbSeconds`,
            runsKey: `meter:${month}:runs`,
        };
    }
    async function add(key, amount) {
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
        async charge(amountGbSeconds, runs = 1) {
            const month = monthKey(now());
            const { gbKey, runsKey } = keys(month);
            await add(gbKey, amountGbSeconds);
            if (runs !== 0)
                await add(runsKey, runs);
        },
        async check() {
            const month = monthKey(now());
            const { gbKey, runsKey } = keys(month);
            const usedGbSeconds = (await store.get(gbKey)) ?? 0;
            const usedRuns = (await store.get(runsKey)) ?? 0;
            const underGb = usedGbSeconds < resolvedCaps.gbSecondsPerMonth;
            const underRuns = resolvedCaps.runsPerMonth === undefined || usedRuns < resolvedCaps.runsPerMonth;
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
