import type { Profile } from './types';

export const SAMPLE_COMPANY = 'Northway Pharma Distribution';
export const SAMPLE_LOT = 'L-2291';

export function sampleProfile(): Profile {
  return {
    product: 'Cold chain vial 10 mL',
    kind: 'fridge',
    labelRange: { min: 2, max: 8 },
    bands: [
      { id: 'b1', name: 'above 8 and up to 15 degrees', lo: 8, loIncl: false, hi: 15, hiIncl: true, hours: 72 },
      { id: 'b2', name: 'above 15 and up to 25 degrees', lo: 15, loIncl: false, hi: 25, hiIncl: true, hours: 12 },
      { id: 'b3', name: 'above 25 degrees', lo: 25, loIncl: false, hi: null, hiIncl: false, hours: null, notAllowed: true },
      { id: 'b4', name: 'below 0 degrees', lo: null, loIncl: false, hi: 0, hiIncl: false, hours: null, notAllowed: true },
    ],
    discard: { below: 0 },
    source: "Maker's stability letter SL-0417, 3 Feb 2026",
    version: 1,
    acceptedBy: 'Quality lead',
  };
}

interface Stretch { start: number; m: number; peak: number }

/** Readings every 30 minutes around 5 degrees, with stretches of `m` readings above 8. A stretch of m readings counts (m + 1) steps. */
function temps(n: number, stretches: Stretch[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(4.6 + ((i * 7) % 9) * 0.1);
  for (const s of stretches) {
    for (let k = 0; k < s.m; k++) out[s.start + k] = 9 + (s.peak - 9) * Math.sin((Math.PI * (k + 1)) / (s.m + 1));
  }
  return out;
}

function stamp(startMs: number, i: number): { d: string; t: string } {
  const iso = new Date(startMs + i * 30 * 60_000).toISOString();
  return { d: iso.slice(0, 10), t: iso.slice(11, 19) };
}

/** Three loggers, three layouts: comma with a summary block, semicolon with decimal commas, one combined time column. */
function layout(kind: 1 | 2 | 3, startMs: number, values: number[], serial: string): string {
  const rows: string[] = [];
  if (kind === 1) {
    rows.push('Device,Cold box logger', `Serial,${serial}`, `Start,${stamp(startMs, 0).d} ${stamp(startMs, 0).t}`, 'Unit,Celsius', '', 'Date,Time,Temperature (°C)');
    values.forEach((v, i) => { const s = stamp(startMs, i); rows.push(`${s.d},${s.t},${v.toFixed(1)}`); });
  } else if (kind === 2) {
    rows.push(`Logger;${serial}`, 'Interval;30 min', '', 'Date;Time;Temp C');
    values.forEach((v, i) => { const s = stamp(startMs, i); rows.push(`${s.d};${s.t};${v.toFixed(1).replace('.', ',')}`); });
  } else {
    rows.push(`Report,${serial}`, '', 'Timestamp,Temperature C');
    values.forEach((v, i) => { const s = stamp(startMs, i); rows.push(`${s.d}T${s.t},${v.toFixed(1)}`); });
  }
  return rows.join('\n') + '\n';
}

export interface SampleTicket { id: string; summary: string; lot: string; fileName: string; text: string }

export function buildSample(): { company: string; lot: string; profile: Profile; tickets: SampleTicket[] } {
  const t1 = layout(1, Date.UTC(2026, 2, 2, 8, 0, 0), temps(192, [{ start: 40, m: 51, peak: 12.4 }]), 'NW-1041');
  const t2 = layout(2, Date.UTC(2026, 2, 9, 8, 0, 0), temps(240, [{ start: 60, m: 61, peak: 13.1 }]), 'NW-2208');
  const t3 = layout(3, Date.UTC(2026, 2, 16, 8, 0, 0), temps(240, [
    { start: 20, m: 15, peak: 11.8 }, { start: 70, m: 11, peak: 12.6 }, { start: 130, m: 9, peak: 10.9 },
  ]), 'NW-3377');
  return {
    company: SAMPLE_COMPANY,
    lot: SAMPLE_LOT,
    profile: sampleProfile(),
    tickets: [
      { id: 'NWD-101', summary: 'Temperature record, shipment to the east depot', lot: SAMPLE_LOT, fileName: 'logger_east_depot.csv', text: t1 },
      { id: 'NWD-102', summary: 'Temperature record, transfer to the city store', lot: SAMPLE_LOT, fileName: 'logger_city_store.csv', text: t2 },
      { id: 'NWD-103', summary: 'Temperature record, delivery to the clinic', lot: SAMPLE_LOT, fileName: 'logger_clinic.csv', text: t3 },
    ],
  };
}

