// A record keeps the name of its product. When that allowance is deleted, no other product's allowance judges it.
import { describe, expect, it } from 'vitest';
import { judge, profileFor, readLogger, type Profile } from '../src/index';

const other = { product: 'Cold chain vial 10 mL', kind: 'fridge', labelRange: { min: 2, max: 8 }, bands: [{ id: 'b1', name: 'above 8', lo: 8, loIncl: false, hi: 15, hiIncl: true, hours: 72 }], discard: null, source: 'letter', version: 1, acceptedBy: 'x' } as Profile;
const read = readLogger('Date,Time,Temperature C\n2026-04-01,08:00:00,5\n2026-04-01,08:30:00,12\n2026-04-01,09:00:00,5\n');

describe('a record whose allowance was deleted', () => {
  it('is a hold with no allowance, not judged by the product that is left', () => {
    const profile = profileFor({ profile: other, profiles: [other] }, { product: 'Migraine antibody pen' });
    expect(profile).toBeNull();
    expect(judge({ read, profile }).verdict).toMatchObject({ verdict: 'hold', ruleNo: 2 });
  });
});
