// A layout a logger maker's own report uses: a comma between date and time, the unit written with the ring sign (U+02DA),
// and several columns side by side. The rows here are made for the test, not taken from any maker's file.
import { describe, expect, it } from 'vitest';
import { PAGE_BREAK, pdfTable } from '../src/index';

const lines = [
  'Data Report',
  'Number of Points: 4 Start Mode: Button Start',
  'Min: -1.0˚C',
  PAGE_BREAK,
  'Date Time ˚C Date Time ˚C',
  '13/03/2025, 18:00:00 5.1 13/03/2025, 20:00:00 9.4',
  '13/03/2025, 19:00:00 5.2 13/03/2025, 21:00:00 5.0',
];

describe('a report with a comma between date and time', () => {
  it('is read column by column, with its unit, and the count matches the report', () => {
    const t = pdfTable(lines);
    expect(t).toMatchObject({ ok: true, count: 4, unit: 'C' });
    if (!t.ok) return;
    expect(t.csv.split('\n')).toEqual(['Date,Time,Temperature (°C)', '13/03/2025,18:00:00,5.1', '13/03/2025,19:00:00,5.2', '13/03/2025,20:00:00,9.4', '13/03/2025,21:00:00,5.0']);
  });
  it('still stops when the count differs from the report', () => {
    const t = pdfTable(lines.map((l) => l.replace('Number of Points: 4', 'Number of Points: 5')));
    expect(t.ok).toBe(false);
  });
});
