import type { Band, Profile, Reading } from './types';

const H_OVER_R = 10_000; // delta H / R in kelvin: 83.144 kJ/mol over 0.0083144 kJ/mol K
const HOUR_MS = 3_600_000;
export const HEAT_NOTE = 'This figure may not be appropriate for this kind of product (Health Canada, GUI-0069).';

export interface Excursion { start: number; end: number; hours: number; peak: number; low: number; bandIds: string[] }

export interface Analysis {
  start: number;
  end: number;
  spanHours: number;
  n: number;
  stepMs: number;
  mean: number;
  peak: number;
  lowest: number;
  above40: number;
  /** how many readings are outside the label's range; absent in a short form stored before it was counted */
  rowsOutside?: number;
  excursions: Excursion[];
  /** the first or last reading is above the label range */
  startsAbove?: boolean;
  endsAbove?: boolean;
  hoursByBand: Record<string, number>;
  /** the longest unbroken stretch in each band, in hours */
  longestByBand?: Record<string, number>;
  uncoveredHours: number;
  /** hours in each stretch the profile has no band for, by key `uncovered:lo:hi` */
  uncoveredByKey: Record<string, number>;
  uncovered: { key: string; name: string; minutes: number }[];
  notAllowed: { bandId: string; name: string; minutes: number }[];
  noData: { minutes: number; gaps: { from: number; to: number; minutes: number }[] };
  discardHit: { value: number } | null;
  heat: { value: number; greyed: boolean; note: string | null };
}

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = xs.slice().sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Time weights: each reading owns the time until the next one; the last one owns a usual step. */
function weights(r: Reading[], step: number): number[] {
  return r.map((x, i) => (i < r.length - 1 ? r[i + 1].t - x.t : step || 1));
}

export function meanTemp(r: Reading[]): number {
  if (r.length === 0) return NaN;
  const step = median(r.slice(1).map((x, i) => x.t - r[i].t));
  const w = weights(r, step);
  let s = 0, ws = 0;
  r.forEach((x, i) => { s += x.temp * w[i]; ws += w[i]; });
  return s / ws;
}

/** The mean kinetic temperature in degrees Celsius. A supporting number, never the verdict. */
export function mkt(r: Reading[]): number {
  if (r.length === 0) return NaN;
  const step = median(r.slice(1).map((x, i) => x.t - r[i].t));
  const w = weights(r, step);
  let s = 0, ws = 0;
  r.forEach((x, i) => { s += w[i] * Math.exp(-H_OVER_R / (x.temp + 273.15)); ws += w[i]; });
  return H_OVER_R / -Math.log(s / ws) - 273.15;
}

/** A band with no hours, or 0 hours, or flagged, is a band the product does not allow. */
export function isNotAllowed(b: Band): boolean {
  return b.notAllowed === true || b.hours === null || b.hours === 0;
}

function inBand(b: Band, t: number): boolean {
  const lo = b.lo === null || (b.loIncl ? t >= b.lo : t > b.lo);
  const hi = b.hi === null || (b.hiIncl ? t <= b.hi : t < b.hi);
  return lo && hi;
}

type Zone = { kind: 'in' } | { kind: 'band'; band: Band } | { kind: 'uncovered'; temp: number };

function zoneOf(p: Profile, t: number): Zone {
  if (t >= p.labelRange.min && t <= p.labelRange.max) return { kind: 'in' };
  const band = p.bands.find((b) => inBand(b, t));
  return band ? { kind: 'band', band } : { kind: 'uncovered', temp: t };
}

function rank(z: Zone): number {
  if (z.kind === 'in') return 0;
  if (z.kind === 'uncovered') return 2;
  return isNotAllowed(z.band) ? 2 : 1;
}

/** Same kind, same distance: the band with the shorter allowance is the stricter one. */
function stricterBand(a: Zone, b: Zone): Zone {
  if (a.kind === 'band' && b.kind === 'band') return (b.band.hours ?? 0) < (a.band.hours ?? 0) ? b : a;
  return a;
}

function distance(p: Profile, t: number): number {
  return t > p.labelRange.max ? t - p.labelRange.max : p.labelRange.min - t;
}

const fmtNum = (n: number): string => String(Number(n.toFixed(2)));

/** The words for a stretch of temperature: "above 25 degrees", "between 0 and 2 degrees". */
export function phrase(lo: number | null, hi: number | null): string {
  if (lo !== null && hi === null) return `above ${fmtNum(lo)} degrees`;
  if (lo === null && hi !== null) return `below ${fmtNum(hi)} degrees`;
  if (lo !== null && hi !== null) return `between ${fmtNum(lo)} and ${fmtNum(hi)} degrees`;
  return 'any temperature';
}

/** The stretch around a temperature that no band of the profile covers. */
function uncoveredRegion(p: Profile, temp: number): { lo: number | null; hi: number | null } {
  const edges = new Set<number>([p.labelRange.min, p.labelRange.max]);
  for (const b of p.bands) { if (b.lo !== null) edges.add(b.lo); if (b.hi !== null) edges.add(b.hi); }
  const sorted = [...edges].sort((a, b) => a - b);
  const below = sorted.filter((e) => e < temp);
  const above = sorted.filter((e) => e > temp);
  return { lo: below.length ? below[below.length - 1] : null, hi: above.length ? above[0] : null };
}

export function analyse(readings: Reading[], profile: Profile | null): Analysis {
  const n = readings.length;
  const dts = readings.slice(1).map((x, i) => x.t - readings[i].t);
  const step = median(dts);

  let peak = -Infinity, lowest = Infinity, above40 = 0;
  for (const x of readings) { if (x.temp > peak) peak = x.temp; if (x.temp < lowest) lowest = x.temp; if (x.temp > 40) above40++; }

  const hoursByBand: Record<string, number> = {};
  const msByBand: Record<string, number> = {};
  const longestMs: Record<string, number> = {};
  let now = { id: '', ms: 0 };
  const uncMs = new Map<string, { name: string; ms: number }>();
  const excursions: Excursion[] = [];
  let uncoveredMs = 0;

  if (profile) {
    let run: { startIdx: number; ms: number; ids: Set<string> } | null = null;
    const closeRun = (endIdx: number) => {
      if (!run) return;
      let pk = -Infinity, lw = Infinity;
      for (let k = run.startIdx; k <= endIdx; k++) { pk = Math.max(pk, readings[k].temp); lw = Math.min(lw, readings[k].temp); }
      excursions.push({ start: readings[run.startIdx].t, end: readings[endIdx].t, hours: run.ms / HOUR_MS, peak: pk, low: lw, bandIds: [...run.ids] });
      run = null;
    };
    for (let i = 0; i < n - 1; i++) {
      const a = zoneOf(profile, readings[i].temp);
      const b = zoneOf(profile, readings[i + 1].temp);
      if (a.kind === 'in' && b.kind === 'in') { closeRun(i); now = { id: '', ms: 0 }; continue; }
      // the careful rule: outside when either reading is outside. The interval goes to the stricter zone (not allowed, or
      // no allowance, before an allowed band), and between zones of the same kind to the one further from the range.
      const da = a.kind === 'in' ? -1 : distance(profile, readings[i].temp);
      const db = b.kind === 'in' ? -1 : distance(profile, readings[i + 1].temp);
      const ra = rank(a), rb = rank(b);
      const z = rb !== ra ? (rb > ra ? b : a) : db > da ? b : db < da ? a : stricterBand(a, b);
      const dt = readings[i + 1].t - readings[i].t;
      let id: string;
      if (z.kind === 'band') {
        id = z.band.id;
        msByBand[id] = (msByBand[id] ?? 0) + dt;
        now = { id, ms: (now.id === id ? now.ms : 0) + dt };
        longestMs[id] = Math.max(longestMs[id] ?? 0, now.ms);
      } else if (z.kind === 'uncovered') {
        now = { id: '', ms: 0 };
        const reg = uncoveredRegion(profile, z.temp);
        id = `uncovered:${reg.lo}:${reg.hi}`;
        const cur = uncMs.get(id) ?? { name: phrase(reg.lo, reg.hi), ms: 0 };
        cur.ms += dt;
        uncMs.set(id, cur);
        uncoveredMs += dt;
      } else id = 'in';
      if (!run) run = { startIdx: i, ms: 0, ids: new Set() };
      run.ms += dt;
      run.ids.add(id);
    }
    closeRun(n - 1);
    for (const id of Object.keys(msByBand)) hoursByBand[id] = msByBand[id] / HOUR_MS;
  }

  const notAllowed = profile
    ? profile.bands.filter((b) => isNotAllowed(b) && msByBand[b.id]).map((b) => ({ bandId: b.id, name: b.name, minutes: msByBand[b.id] / 60_000 }))
    : [];

  const gaps: Analysis['noData']['gaps'] = [];
  let gapMin = 0;
  for (let i = 0; i < n - 1; i++) {
    const dt = readings[i + 1].t - readings[i].t;
    if (step > 0 && dt > 2 * step) {
      const minutes = dt / 60_000;
      gaps.push({ from: readings[i].t, to: readings[i + 1].t, minutes });
      gapMin += minutes;
    }
  }

  let discardHit: Analysis['discardHit'] = null;
  if (profile?.discard) {
    const { below, above } = profile.discard;
    if (below !== undefined && lowest < below) discardHit = { value: lowest };
    else if (above !== undefined && peak > above) discardHit = { value: peak };
  }

  const kind = profile?.kind;
  const greyed = !(kind === 'room' || kind === 'other');

  return {
    start: n ? readings[0].t : 0,
    end: n ? readings[n - 1].t : 0,
    spanHours: n ? (readings[n - 1].t - readings[0].t) / HOUR_MS : 0,
    n, stepMs: step,
    mean: meanTemp(readings), peak, lowest, above40,
    rowsOutside: profile ? readings.filter((x) => zoneOf(profile, x.temp).kind !== 'in').length : 0,
    excursions, hoursByBand,
    startsAbove: !!profile && n > 0 && readings[0].temp > profile.labelRange.max,
    endsAbove: !!profile && n > 0 && readings[n - 1].temp > profile.labelRange.max,
    longestByBand: Object.fromEntries(Object.entries(longestMs).map(([k, v]) => [k, v / HOUR_MS])),
    uncoveredHours: uncoveredMs / HOUR_MS,
    uncoveredByKey: Object.fromEntries([...uncMs.entries()].map(([k, v]) => [k, v.ms / HOUR_MS])),
    uncovered: [...uncMs.entries()].map(([key, v]) => ({ key, name: v.name, minutes: v.ms / 60_000 })),
    notAllowed,
    noData: { minutes: gapMin, gaps },
    discardHit,
    heat: { value: mkt(readings), greyed, note: greyed ? HEAT_NOTE : null },
  };
}
