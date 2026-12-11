// Two published US labels as starting points. Their hours and handling rules are the labels' own, with the label named as
// the source. Nobody has accepted them, so they hold until a person reads them against the product's own document.
import { describe, expect, it } from 'vitest';
import { checkProfileProposal, judge, PUBLISHED_LABELS, profileFromLabel, readLogger } from '../src';
import { csvText, flat, series } from './helpers';

const asProposal = (p: ReturnType<typeof profileFromLabel>) => ({
  product: p.product, kind: p.kind, labelRange: p.labelRange, source: p.source, handling: p.handling, totalHours: p.totalHours,
  bands: p.bands.map((b) => ({ name: b.name, lo: b.lo, hi: b.hi, hours: b.hours, notAllowed: b.notAllowed })),
});
const read = (temps: number[]) => {
  const r = readLogger(csvText(series(temps)));
  if (!r.ok) throw new Error(r.reason);
  return r;
};

describe('published labels as starting points', () => {
  it('there are two, one with a total over several periods and one with a handling rule', () => {
    expect(PUBLISHED_LABELS.map((l) => l.name)).toEqual(['Label example: 7 days in all, may go back', 'Label example: 7 days, not back in the fridge']);
  });
  for (const l of PUBLISHED_LABELS) {
    const p = profileFromLabel(l.name, []);
    it(`${l.name}: carries hours and a named source and passes the check`, () => {
      expect(p.source).toMatch(/set id [0-9a-f-]{36}/);
      expect(p.source).toMatch(/Storage and Handling/);
      expect(checkProfileProposal(asProposal(p))).toEqual({ ok: true });
    });
    it(`${l.name}: is not accepted, so every verdict is Hold until a person accepts it`, () => {
      expect(p.acceptedBy).toBeUndefined();
      expect(judge({ read: read(flat(5, 6)), profile: p }).verdict).toMatchObject({ verdict: 'hold', ruleNo: 2 });
    });
    it(`${l.name}: once accepted, a calm record releases and a frozen one holds`, () => {
      const accepted = { ...p, acceptedBy: 'A quality person' };
      expect(judge({ read: read(flat(5, 6)), profile: accepted }).verdict.verdict).toBe('release');
      expect(judge({ read: read([5, 5, -2, -2, 5, 5]), profile: accepted }).verdict.verdict).not.toBe('release');
    });
  }
  it('the total label allows 168 hours up to 30 degrees and releases a trip back to the fridge', () => {
    const p = { ...profileFromLabel(PUBLISHED_LABELS[0].name, []), acceptedBy: 'x' };
    const trip = [...flat(5, 4), ...flat(20, 40), ...flat(5, 4)];
    expect(judge({ read: read(trip), profile: p }).verdict.verdict).toBe('release');
  });
  it('the not-back label holds a record that is seen back in the fridge after time out', () => {
    const p = { ...profileFromLabel(PUBLISHED_LABELS[1].name, []), acceptedBy: 'x' };
    const trip = [...flat(5, 4), ...flat(20, 40), ...flat(5, 4)];
    expect(judge({ read: read(trip), profile: p }).verdict).toMatchObject({ verdict: 'hold', ruleNo: 6, ruleLabel: '6d' });
  });
});
