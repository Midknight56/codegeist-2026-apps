// The "what this limit means" lines shown before a person accepts an allowance (blind round 16).
import { describe, expect, it } from 'vitest';
import { buildSample, meaningOf } from '../src/index';

describe('what an allowance means, in plain lines', () => {
  const p = buildSample().profile;
  it('says what each band allows over the life of a lot, and what is not allowed', () => {
    const lines = meaningOf(p);
    expect(lines[0]).toBe('A lot of Cold chain vial 10 mL may spend 72 hours in all, over every shipment, above 8 and up to 15 degrees. After that it is a Hold.');
    expect(lines).toContain('A lot may spend 12 hours in all above 15 and up to 25 degrees. After that it is a Hold.');
    expect(lines).toContain('Time above 25 degrees is not allowed. Any is a Hold.');
  });
  it('says how long a gap with no readings may last, and that 30 minutes is the number used when the product names none', () => {
    expect(meaningOf(p)).toContain('A gap of more than 30 minutes with no readings holds the record (30 minutes, because this allowance names no other number).');
    expect(meaningOf({ ...p, maxNoDataMinutes: 45 })).toContain('A gap of more than 45 minutes with no readings holds the record.');
  });
  it('says from how many minutes a stretch out of the range counts, and that 60 is the number used when the label says none', () => {
    const lines = meaningOf({ ...p, handling: { oneTime: true } });
    expect(lines).toContain('A stretch out of the range counts as taken out only from 60 minutes (60 minutes, because this allowance names no other number).');
    expect(meaningOf({ ...p, handling: { oneTime: true, outMinutes: 90 } })).toContain('A stretch out of the range counts as taken out only from 90 minutes.');
    expect(meaningOf(p).some((l) => l.includes('counts as taken out'))).toBe(false);
  });
  it('follows the order of the rules: a range that a discard reading already covers is not also called a Hold', () => {
    // the sample: below 0 degrees is both discard and not allowed; rule 3 decides before rule 4, so no Hold line for it
    expect(meaningOf(p)).not.toContain('Time below 0 degrees is not allowed. Any is a Hold.');
    expect(meaningOf(p)).toContain('A reading below 0 degrees means discard: the record is Rejected.');
    const wider = { ...p, bands: p.bands.map((b) => (b.notAllowed && b.hi === 0 ? { ...b, name: 'below 2 degrees', hi: 2 } : b)) };
    expect(meaningOf(wider)).toContain('Time below 2 degrees is not allowed. Any is a Hold, unless a reading is below 0 degrees, which rejects the record first.');
    expect(meaningOf({ ...p, discard: null })).toContain('Time below 0 degrees is not allowed. Any is a Hold.');
  });
  it('says what a discard reading does', () => {
    expect(meaningOf(p)).toContain('A reading below 0 degrees means discard: the record is Rejected.');
  });
  it('says the handling rules and the stretch limit when there are some', () => {
    const lines = meaningOf({ ...p, handling: { oneTime: true, noReturn: true, useWithinHours: 168 }, totalHours: 100, bands: p.bands.map((b, i) => (i === 0 ? { ...b, maxStretchHours: 24 } : b)) });
    expect(lines).toContain('All bands together: at most 100 hours in all.');
    expect(lines).toContain('One stretch in a band may last at most 24 hours (above 8 and up to 15 degrees).');
    expect(lines).toContain('It may leave the range one time only.');
    expect(lines).toContain('Once out, it may not go back into the range.');
    expect(lines).toContain('It must be used within 7 days of first leaving the range.');
  });
  it('treats a band with no hours as not allowed, as the rules do, and says nothing is used until it is accepted', () => {
    const lines = meaningOf({ ...p, bands: [{ id: 'x', name: 'above 8 degrees', lo: 8, loIncl: false, hi: null, hiIncl: false, hours: null }], acceptedBy: undefined });
    expect(lines).toContain('Time above 8 degrees is not allowed. Any is a Hold.');
    expect(lines[lines.length - 1]).toBe('Until a quality person accepts it, no verdict uses this allowance: every verdict is a Hold.');
  });
});
