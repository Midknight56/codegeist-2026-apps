// A label gives "7 days" and the app counts in hours: the screen says both, so 168 is not a new number to the reader.
import { describe, expect, it } from 'vitest';
import { daysNote, profileFromLabel } from '../src/index';

describe('an allowance of a week or more is also said in days', () => {
  it('names the days, the hours and the band', () => {
    const p = profileFromLabel('Label example: 7 days, not back in the fridge', []);
    expect(daysNote(p)).toEqual(['Allowed above 8 and up to 30 degrees: 7 days (168 hours).']);
  });
  it('says nothing for hours that a letter gives as hours, or for a number that is not whole days', () => {
    const p = profileFromLabel('Label example: 7 days, not back in the fridge', []);
    const short = { ...p, bands: p.bands.map((b) => (b.hours === 168 ? { ...b, hours: 72 } : b)) };
    expect(daysNote(short)).toEqual([]);
    expect(daysNote({ ...p, bands: p.bands.map((b) => (b.hours === 168 ? { ...b, hours: 170 } : b)) })).toEqual([]);
    expect(daysNote(null)).toEqual([]);
  });
});
