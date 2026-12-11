import { describe, expect, it } from 'vitest';
import { createMeter, gbSeconds, monthKey, type MeterStore } from '../src/meter';

function memoryStore(): MeterStore {
  const data = new Map<string, number>();
  return {
    async get(key) {
      return data.get(key);
    },
    async set(key, v) {
      data.set(key, v);
    },
  };
}

describe('meter', () => {
  it('formats UTC month keys', () => {
    expect(monthKey(new Date('2026-12-06T23:00:00Z'))).toBe('2026-12');
    expect(monthKey(new Date('2027-01-01T00:00:00Z'))).toBe('2027-01');
  });

  it('computes gbSeconds accurately', () => {
    expect(gbSeconds(1024, 1000)).toBe(1);
    expect(gbSeconds(512, 2500)).toBe(1.25);
    expect(gbSeconds(0, 5000)).toBe(0);
  });

  it('tracks charges and stops at the GB-seconds cap', async () => {
    const store = memoryStore();
    const clock = () => new Date('2026-12-10T12:00:00Z');
    const meter = createMeter(store, { gbSecondsPerMonth: 10 }, clock);

    expect(await meter.check()).toEqual({
      ok: true,
      usedGbSeconds: 0,
      usedRuns: 0,
      caps: { gbSecondsPerMonth: 10 },
      month: '2026-12',
    });

    await meter.charge(4.5);
    await meter.charge(5.4, 2);
    const beforeCap = await meter.check();
    expect(beforeCap.ok).toBe(true);
    expect(beforeCap.usedGbSeconds).toBeCloseTo(9.9);
    expect(beforeCap.usedRuns).toBe(3);

    await meter.charge(0.1, 0);
    const atCap = await meter.check();
    expect(atCap.ok).toBe(false);
    expect(atCap.usedGbSeconds).toBeCloseTo(10);
    expect(atCap.usedRuns).toBe(3);
  });

  it('enforces runsPerMonth when configured', async () => {
    const store = memoryStore();
    const meter = createMeter(
      store,
      { gbSecondsPerMonth: 500, runsPerMonth: 2 },
      () => new Date('2026-12-15T00:00:00Z'),
    );

    await meter.charge(1);
    expect((await meter.check()).ok).toBe(true);

    await meter.charge(1);
    const res = await meter.check();
    expect(res.ok).toBe(false);
    expect(res.usedRuns).toBe(2);
  });

  it('resets usage on month rollover', async () => {
    const store = memoryStore();
    let current = new Date('2026-12-31T23:59:59Z');
    const meter = createMeter(
      store,
      { gbSecondsPerMonth: 500, runsPerMonth: 1 },
      () => current,
    );

    await meter.charge(500);
    const dec = await meter.check();
    expect(dec.ok).toBe(false);
    expect(dec.month).toBe('2026-12');

    current = new Date('2027-01-01T00:00:00Z');
    const jan = await meter.check();
    expect(jan).toEqual({
      ok: true,
      usedGbSeconds: 0,
      usedRuns: 0,
      caps: { gbSecondsPerMonth: 500, runsPerMonth: 1 },
      month: '2027-01',
    });
  });
});

describe('meter: two charges at the same moment (rule 94)', () => {
  // A store with a swap (set that returns the old value). The first get of charge A waits until charge B is done,
  // so A writes over B: the case two Forge functions charging at once can hit.
  function racyStore(withSwap: boolean) {
    const data = new Map<string, number>();
    let hold: Promise<void> | null = null;
    let release: () => void = () => {};
    const store: MeterStore & { hold(): void; release(): void } = {
      async get(key) { const v = data.get(key); if (hold && key.endsWith('gbSeconds')) { const h = hold; hold = null; await h; } return v; },
      async set(key, v) { data.set(key, v); },
      hold() { hold = new Promise((r) => { release = r; }); },
      release() { release(); },
    };
    if (withSwap) store.swap = async (key, v) => { const before = data.get(key); data.set(key, v); return before; };
    return { store, data };
  }

  it('with a swap, a charge that wrote over another adds the lost amount back', async () => {
    const { store, data } = racyStore(true);
    const meter = createMeter(store, { gbSecondsPerMonth: 500 }, () => new Date('2026-12-10T12:00:00Z'));
    store.hold();
    const a = meter.charge(3, 0);
    await meter.charge(5, 0);
    store.release();
    await a;
    expect(data.get('meter:2026-12:gbSeconds')).toBe(8);
  });
});

