import type { Profile, Reading } from '../src/types';

export const BASE = Date.UTC(2026, 2, 1, 8, 0, 0);
export const MIN = 60_000;
export const HOUR = 3_600_000;

export function at(minutes: number): number {
  return BASE + minutes * MIN;
}

/** Readings every `stepMin` minutes. */
export function series(temps: number[], stepMin = 30, startMin = 0): Reading[] {
  return temps.map((temp, i) => ({ t: at(startMin + i * stepMin), temp }));
}

/** A run of `n` readings at one temperature. */
export function flat(temp: number, n: number): number[] {
  return Array.from({ length: n }, () => temp);
}

export function sampleProfile(over: Partial<Profile> = {}): Profile {
  return {
    product: 'Sample vial',
    kind: 'fridge',
    labelRange: { min: 2, max: 8 },
    bands: [
      { id: 'b1', name: 'above 8 and up to 15 degrees', lo: 8, loIncl: false, hi: 15, hiIncl: true, hours: 72 },
      { id: 'b2', name: 'above 15 and up to 25 degrees', lo: 15, loIncl: false, hi: 25, hiIncl: true, hours: 12 },
      { id: 'b3', name: 'above 25 degrees', lo: 25, loIncl: false, hi: null, hiIncl: false, hours: null, notAllowed: true },
      { id: 'b4', name: 'below 0 degrees', lo: null, loIncl: false, hi: 0, hiIncl: false, hours: null, notAllowed: true },
    ],
    discard: { below: 0 },
    source: 'Maker stability letter SL-0417, 3 Feb 2026',
    version: 1,
    acceptedBy: 'Quality lead',
    ...over,
  };
}

/** Logger text in the comma layout with a summary block. */
export function csvText(rows: Reading[], opts: { unit?: 'C' | 'F'; delim?: ',' | ';' | '\t'; header?: string; decimalComma?: boolean } = {}): string {
  const d = opts.delim ?? ',';
  const unit = opts.unit ?? 'C';
  const header = opts.header ?? `Date${d}Time${d}Temperature (${unit === 'C' ? '°C' : '°F'})`;
  const lines = ['Device' + d + 'Logger A', 'Serial' + d + '12345', '', header];
  for (const r of rows) {
    const dt = new Date(r.t).toISOString();
    const v = unit === 'F' ? r.temp * 9 / 5 + 32 : r.temp;
    let s = v.toFixed(1);
    if (opts.decimalComma) s = s.replace('.', ',');
    lines.push(`${dt.slice(0, 10)}${d}${dt.slice(11, 19)}${d}${s}`);
  }
  return lines.join('\n');
}
