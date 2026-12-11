// Rule 93: the hourly sweep keeps a free site inside its own monthly cap.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createMeter } from '@cg/kit';
import { runSweep, chainNext, runCheck, CHECK_RESERVE_GBS, type SweepDeps } from '../server/sweep';

const NOW = new Date('2026-12-10T02:00:00Z');
const at = (min: number) => new Date(NOW.getTime() + min * 60_000).toISOString();
const ROUTE = { stop: 'released' } as any;

function deps(records: Record<string, string | null | undefined>, o: { cap?: number; used?: number } = {}) {
  const calls: string[] = [];
  const store = new Map<string, number>();
  if (o.used) store.set('meter:2026-12:gbSeconds', o.used);
  const meter = createMeter({ get: async (k) => store.get(k), set: async (k, v) => { store.set(k, v); } }, { gbSecondsPerMonth: o.cap ?? 500 }, () => NOW);
  const pushed: { key: string; delaySeconds: number }[] = [];
  const reserved: number[] = [];
  const queued = new Map<string, string>();
  let clock = 0;
  const d: SweepDeps = {
    targets: async () => { calls.push('targets'); return Object.keys(records); },
    loadRecord: async (k) => { calls.push(`load ${k}`); const n = records[k]; return n === undefined ? null : { route: ROUTE, nextAt: n }; },
    meter: { check: async () => { calls.push('meter.check'); return meter.check(); }, charge: async (gb, runs) => { calls.push('meter.charge'); return meter.charge(gb, runs); } },
    setBanner: async () => { calls.push('banner'); },
    queuedAt: async (k) => queued.get(k) ?? null,
    markQueued: async (k, when) => { queued.set(k, when); },
    push: async (events) => { calls.push('push'); for (const e of events) { pushed.push({ key: e.key, delaySeconds: e.delaySeconds }); reserved.push(e.reserved); } },
    now: () => NOW,
    ms: () => (clock += 400),
    memoryMb: 256,
    maxPerRun: 40,
    log: () => {},
  };
  return { d, calls, pushed, store, queued, reserved, used: () => store.get('meter:2026-12:gbSeconds') ?? 0 };
}

describe('rule 93: the sweep', () => {
  it('(a) with 0 trackers makes one storage read and nothing else', async () => {
    const w = deps({});
    await runSweep(w.d);
    expect(w.calls).toEqual(['targets']);
    expect(w.pushed).toEqual([]);
  });

  it('(b) is charged to the meter when it has work', async () => {
    const w = deps({ 'github:a/b#1': at(-1) });
    await runSweep(w.d);
    expect(w.calls).toContain('meter.charge');
    expect(w.store.get('meter:2026-12:gbSeconds')).toBeGreaterThan(0);
    expect(w.store.get('meter:2026-12:runs')).toBe(1);
  });

  it('(c) past the cap queues nothing, not even a read due soon', async () => {
    const w = deps({ 'github:a/b#1': at(-1), 'github:a/b#2': at(7), 'github:a/b#3': null }, { used: 600 });
    await runSweep(w.d);
    expect(w.pushed).toEqual([]);
    expect(w.calls).not.toContain('push');
  });

  it('(d) a read due in 7 minutes is pushed with delayInSeconds 420; one due now with 0', async () => {
    const w = deps({ 'github:a/b#1': at(7), 'github:a/b#2': at(-3) });
    await runSweep(w.d);
    expect(w.pushed).toEqual(expect.arrayContaining([{ key: 'github:a/b#1', delaySeconds: 420 }, { key: 'github:a/b#2', delaySeconds: 0 }]));
    expect(w.pushed).toHaveLength(2);
  });

  it('(d) the delay is held to 0 to 900 seconds: 15 minutes or more is left for a later sweep', async () => {
    const w = deps({ 'github:a/b#1': at(14.99), 'github:a/b#2': at(15) });
    await runSweep(w.d);
    expect(w.pushed.map((p) => p.key)).toEqual(['github:a/b#1']);
    for (const p of w.pushed) { expect(p.delaySeconds).toBeGreaterThanOrEqual(0); expect(p.delaySeconds).toBeLessThanOrEqual(900); }
  });

  it('(e) a read due in 2 hours is left for a later sweep', async () => {
    const w = deps({ 'github:a/b#1': at(120) });
    await runSweep(w.d);
    expect(w.pushed).toEqual([]);
  });

  it('reads the records together, not one after another', async () => {
    let open = 0, most = 0;
    const w = deps({ 'github:a/b#1': at(120), 'github:a/b#2': at(120), 'github:a/b#3': at(120) });
    const load = w.d.loadRecord;
    w.d.loadRecord = async (k) => { open++; most = Math.max(most, open); await new Promise((r) => setTimeout(r, 5)); open--; return load(k); };
    await runSweep(w.d);
    expect(most).toBe(3);
  });

  it('a read already queued for that time is not queued twice', async () => {
    const w = deps({ 'github:a/b#1': at(7) });
    w.queued.set('github:a/b#1', at(7));
    await runSweep(w.d);
    expect(w.pushed).toEqual([]);
  });
});

describe('rule 93: the 5 minute reads after a release go on by themselves', () => {
  it('after a check, a next read 5 minutes away is queued with delayInSeconds 300', async () => {
    const w = deps({ 'github:a/b#1': at(5) });
    await chainNext(w.d, 'github:a/b#1');
    expect(w.pushed).toEqual([{ key: 'github:a/b#1', delaySeconds: 300 }]);
    expect(w.queued.get('github:a/b#1')).toBe(at(5));
  });

  it('a next read 60 minutes away, none at all, or past the cap is not queued', async () => {
    for (const w of [deps({ 'github:a/b#1': at(60) }), deps({ 'github:a/b#1': null }), deps({ 'github:a/b#1': at(5) }, { used: 600 })]) {
      await chainNext(w.d, 'github:a/b#1');
      expect(w.pushed).toEqual([]);
    }
  });
});

describe('rule 93: no five minute claim stands as proof of the current build', () => {
  const root = join(__dirname, '..', '..', '..');
  const files = [
    'docs/reports/out-for-delivery/PROOFS.md', 'docs/submission/out-for-delivery/PROOFS.md',
    'docs/reports/out-for-delivery/live-wait-mp-10-11.json', 'docs/submission/out-for-delivery/records/live-wait-mp-10-11.txt',
    'docs/submission/out-for-delivery/devpost.md', 'docs/submission/out-for-delivery/help.md',
    'docs/submission/out-for-delivery/JUDGES-MORE.md', 'apps/out-for-delivery/JUDGES.md',
  ];
  for (const f of files) {
    it(`${f}: every five minute line says it was the build before 10 Dec 2026`, ({ skip }) => {
      skip(!existsSync(join(root, f)), `needs ${f}, a working file that is not in the public copy`);
      const lines = readFileSync(join(root, f), 'utf8').split('\n').filter((l) => /\bfive minute|\b5 minute|every 5 min/i.test(l));
      for (const l of lines) expect(l, l.slice(0, 160)).toMatch(/before rule 93|every hour since 10 Dec 2026|after a release/);
    });
  }
});

describe('rule 94: a site never runs far past its cap', () => {
  it('the reserve is the most one check can cost: 30 seconds at 256 MB, 7.5 GB s', () => {
    expect(CHECK_RESERVE_GBS).toBe(7.5);
    const m = readFileSync(join(__dirname, '..', 'manifest.yml'), 'utf8');
    const fn = m.slice(m.indexOf('- key: check-fn'), m.indexOf('- key: where-fn'));
    expect(fn).toMatch(/timeoutSeconds: 30\b/);
  });

  it('past the cap the sweep reads no record: one tracker list, one meter read, the banner', async () => {
    const w = deps({ 'github:a/b#1': at(-1), 'github:a/b#2': at(7) }, { used: 600 });
    await runSweep(w.d);
    expect(w.calls.filter((c) => c.startsWith('load'))).toEqual([]);
    expect(w.calls.slice(0, 3)).toEqual(['targets', 'meter.check', 'banner']);
  });

  it('the sweep queues no more checks than the meter has left at 7.5 GB s a check, and sets that much aside', async () => {
    const recs: Record<string, string> = {};
    for (let i = 1; i <= 10; i++) recs[`github:a/b#${i}`] = at(-i);
    const w = deps(recs, { used: 480 });
    await runSweep(w.d);
    expect(w.pushed).toHaveLength(2);
    expect(w.reserved).toEqual([7.5, 7.5]);
    expect(w.used()).toBeGreaterThanOrEqual(480 + 15);
  });

  it('a chained read sets 7.5 aside, and is not queued when less than that is left', async () => {
    const ok = deps({ 'github:a/b#1': at(5) }, { used: 100 });
    await chainNext(ok.d, 'github:a/b#1');
    expect(ok.reserved).toEqual([7.5]);
    expect(ok.used()).toBe(107.5);
    const low = deps({ 'github:a/b#1': at(5) }, { used: 495 });
    await chainNext(low.d, 'github:a/b#1');
    expect(low.pushed).toEqual([]);
  });

  it('a queued check reads the meter itself: past the cap it makes 0 outside calls', async () => {
    const w = deps({}, { used: 600 });
    let reads = 0;
    const r = await runCheck(w.d, { key: 'github:a/b#1' }, async () => { reads++; });
    expect(r).toBe('turned away');
    expect(reads).toBe(0);
    expect(w.calls).toContain('meter.check');
  });

  it('a check with its 7.5 set aside runs when only that reserve is over the cap, and is charged what it really cost', async () => {
    const w = deps({}, { used: 503 });
    let reads = 0;
    const r = await runCheck(w.d, { key: 'github:a/b#1', reserved: 7.5 }, async () => { reads++; });
    expect(r).toBe('ran');
    expect(reads).toBe(1);
    // 503 - 7.5 set aside + 400 ms at 256 MB (0.1 GB s)
    expect(w.used()).toBeCloseTo(495.6, 5);
  });

  it('the site meter uses the storage set that returns the old value, so two charges at once both count', () => {
    const src = readFileSync(join(__dirname, '..', 'server', 'index.ts'), 'utf8');
    const store = src.slice(src.indexOf('export const meter = createMeter('), src.indexOf('{ gbSecondsPerMonth: 500'));
    expect(store).toMatch(/swap:/);
    expect(store).toMatch(/keyPolicy: 'OVERRIDE', returnValue: 'PREVIOUS'/);
  });

  it('a check turned away gives back what was set aside for it', async () => {
    const w = deps({}, { used: 520 });
    const r = await runCheck(w.d, { key: 'github:a/b#1', reserved: 7.5 }, async () => {});
    expect(r).toBe('turned away');
    expect(w.used()).toBeCloseTo(512.5, 5);
  });
});

describe('rule 93: the manifest', () => {
  it('runs the sweep every hour, not every five minutes', () => {
    const m = readFileSync(join(__dirname, '..', 'manifest.yml'), 'utf8');
    const block = m.slice(m.indexOf('key: out-for-delivery-sweep'), m.indexOf('key: out-for-delivery-weekly'));
    expect(block).toMatch(/interval: hour\b/);
    expect(m).not.toMatch(/fiveMinute/);
  });
});
