import { describe, it, expect } from 'vitest';
import { analyse, mkt, meanTemp } from '../src/index';
import { series, flat, sampleProfile, at } from './helpers';

describe('time outside the range (careful rule)', () => {
  it('a stretch of m readings outside counts (m+1) steps: the step before and after count too', () => {
    // step 30 min; 3 readings at 11.0 -> 4 intervals = 2 hours
    const a = analyse(series([5, 5, 11, 11, 11, 5, 5]), sampleProfile());
    expect(a.excursions).toHaveLength(1);
    expect(a.excursions[0].hours).toBe(2);
    expect(a.hoursByBand.b1).toBe(2);
    expect(a.excursions[0].start).toBe(at(30));
    expect(a.excursions[0].end).toBe(at(30 + 4 * 30));
  });
  it('an interval goes to the band further from the range', () => {
    // 5 -> 20 (one hour step): ends in band b2 (above 15), start in range: whole interval is b2
    const a = analyse(series([5, 20, 5], 60), sampleProfile());
    expect(a.hoursByBand.b2).toBe(2);
    expect(a.hoursByBand.b1 ?? 0).toBe(0);
  });
  it('11 then 20 goes to the further band, b2', () => {
    const a = analyse(series([5, 11, 20, 5], 60), sampleProfile());
    expect(a.hoursByBand.b1).toBe(1); // 5 -> 11
    expect(a.hoursByBand.b2).toBe(2); // 11 -> 20 and 20 -> 5
  });
  it('a record that crosses the range twice has two excursions', () => {
    const a = analyse(series([5, 11, 5, 5, 11, 5]), sampleProfile());
    expect(a.excursions).toHaveLength(2);
  });
  it('a cold excursion counts too', () => {
    const a = analyse(series([5, 1, 5]), sampleProfile());
    expect(a.excursions).toHaveLength(1);
    expect(a.uncoveredHours).toBe(1); // between 0 and 2 the profile holds no band
  });
  it('time in a not allowed band is listed in minutes with its words', () => {
    const a = analyse(series([5, 26, 26, 26, 5], 10), sampleProfile());
    expect(a.notAllowed).toEqual([{ bandId: 'b3', name: 'above 25 degrees', minutes: 40 }]);
  });
  it('inside the range is not an excursion; the edges belong to the range', () => {
    const a = analyse(series([2, 8, 2, 8]), sampleProfile());
    expect(a.excursions).toHaveLength(0);
  });
  it('peak, lowest and the count of readings above 40 degrees', () => {
    const a = analyse(series([5, 11.5, 41, 5]), sampleProfile());
    expect(a.peak).toBe(41);
    expect(a.lowest).toBe(5);
    expect(a.above40).toBe(1);
  });
});

describe('gaps', () => {
  it('a gap longer than twice the usual step is no data, counted in full', () => {
    const readings = [...series([5, 5, 5], 10), ...series([5, 5], 10, 20 + 57)];
    const a = analyse(readings, sampleProfile());
    expect(a.noData.gaps).toHaveLength(1);
    expect(a.noData.minutes).toBe(57);
  });
  it('a gap of exactly twice the step is not a gap', () => {
    const a = analyse(series([5, 5, 5, 5], 10).filter((_, i) => i !== 2), sampleProfile());
    expect(a.noData.minutes).toBe(0);
  });
});

describe('the mean and the mean kinetic temperature', () => {
  it('a constant 5.0 gives 5.0', () => {
    expect(mkt(series(flat(5, 96), 60))).toBeCloseTo(5, 6);
    expect(meanTemp(series(flat(5, 96), 60))).toBeCloseTo(5, 6);
  });
  it('96 hours: 77 at 5.0 and 19 at 11.0 gives mean 6.19 and heat figure 6.58', () => {
    const r = series([...flat(5, 77), ...flat(11, 19)], 60);
    expect(r).toHaveLength(96);
    expect(meanTemp(r).toFixed(2)).toBe('6.19');
    expect(mkt(r).toFixed(2)).toBe('6.58');
  });
  it('is not below the mean', () => {
    const r = series([...flat(2, 10), ...flat(12, 10)], 60);
    expect(mkt(r)).toBeGreaterThan(meanTemp(r));
  });
  it('is shown in grey for fridge, frozen and biologic products, never for room products', () => {
    const r = series(flat(5, 10), 60);
    for (const kind of ['fridge', 'frozen', 'biologic'] as const) {
      const a = analyse(r, sampleProfile({ kind }));
      expect(a.heat.greyed).toBe(true);
      expect(a.heat.note).toBe('This figure may not be appropriate for this kind of product (Health Canada, GUI-0069).');
    }
    const room = analyse(r, sampleProfile({ kind: 'room' }));
    expect(room.heat.greyed).toBe(false);
    expect(room.heat.note).toBeNull();
  });
});
