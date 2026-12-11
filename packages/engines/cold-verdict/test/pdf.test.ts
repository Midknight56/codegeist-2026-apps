// The lines of a text PDF turned into the table the reader already reads. Nothing is dropped without saying so.
import { describe, it, expect } from 'vitest';
import { pdfTable, readLogger } from '../src';

const head = ['ColdChain Logger report', 'Serial LT 4411', 'Date Time Temperature (°C) Status'];
const rows = ['2026-04-01 08:00:00 5.0 OK', '2026-04-01 08:30:00 9.4 ALARM', '2026-04-01 09:00:00 5.1 OK'];
const made = (lines: string[]) => {
  const r = pdfTable(lines);
  if (!r.ok) throw new Error(r.reason);
  return r;
};

describe('a text PDF of a logger', () => {
  it('becomes a table the reader reads, with the unit from the page', () => {
    const t = made([...head, ...rows, '2026-04-02 10:15 Page 1 of 1']);
    expect(t.count).toBe(3);
    const r = readLogger(t.csv);
    expect(r.ok && r.readings.map((x) => x.temp)).toEqual([5, 9.4, 5.1]);
  });
  it('reads numbered rows, slash dates, decimal commas and two tables side by side', () => {
    expect(made(['Temp. in deg C', '1 02/03/2026 08:00 4,5', '2 02/03/2026 08:30 4,6', '3 02/03/2026 09:00 4,7']).csv).toContain('02/03/2026,08:30,4.6');
    const two = made(['°F', '2026-04-01 08:00 41.0 2026-04-01 09:00 42.8', '2026-04-01 08:30 41.9 2026-04-01 09:30 43.0']);
    expect(two.count).toBe(4);
    expect(two.csv.split('\n').slice(1)).toEqual(['2026-04-01,08:00,41.0', '2026-04-01,08:30,41.9', '2026-04-01,09:00,42.8', '2026-04-01,09:30,43.0']);
  });
  it('asks the reader for the unit when the page does not say it', () => {
    const r = readLogger(made(rows).csv);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.needs).toBe('unit');
  });
});

describe('what it refuses', () => {
  const no = (lines: string[]) => {
    const r = pdfTable(lines);
    expect(r.ok).toBe(false);
    return r.ok ? '' : r.reason;
  };
  it('pages that are pictures', () => { expect(no([])).toMatch(/pictures of pages/); });
  it('a page with no table of readings', () => { expect(no(['Certificate of calibration', 'Passed'])).toMatch(/No table/); });
  it('a row it cannot read, so no reading is left out in silence', () => {
    expect(no([...head, ...rows, '2026-04-01 09:30:00 ---- ERROR'])).toContain('2026-04-01 09:30:00');
  });
  it('two numbers in a row, such as temperature and humidity', () => {
    expect(no(['Date Time °C %RH', '2026-04-01 08:00 5.0 44.1', '2026-04-01 08:30 5.2 45.0', '2026-04-01 09:00 5.3 45.2'])).toMatch(/more than one number/);
  });
  it('a count on the page that differs from the rows read', () => {
    expect(no([...head, 'Number of readings: 4', ...rows])).toMatch(/says 4 readings.*3/);
  });
  it('both units on one report', () => {
    expect(no(['Limits 2 °C to 8 °C (36 °F to 46 °F)', ...rows])).toMatch(/both/);
  });
});
