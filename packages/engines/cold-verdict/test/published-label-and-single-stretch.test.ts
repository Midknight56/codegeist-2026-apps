// A published vaccine label typed in as the allowance, and a maker's limit on one single stretch.
import { describe, expect, it } from 'vitest';
import { checkNote, checkProfileProposal, judge, judgeLot, lookAhead, normalizeBand, VERDICT_RULES, type Profile, type Reading } from '../src';

const HOUR = 3_600_000;
/** Half hourly readings: each piece is [hours, degrees]. */
const readings = (day: number, ...pieces: [number, number][]): Reading[] => {
  const out: Reading[] = [];
  let t = Date.UTC(2026, 2, day);
  for (const [hours, temp] of pieces) for (let i = 0; i < hours * 2; i++, t += HOUR / 2) out.push({ t, temp });
  out.push({ t, temp: 5 });
  return out;
};
const read = (r: Reading[]) => ({ ok: true as const, readings: r, unit: 'C' as const, mapping: { date: 0, time: null, temperature: 1 }, delimiter: ',', headerRow: 0, columns: [], notes: [], skipped: 0 });
const lot = (p: Profile, ...records: Reading[][]) => judgeLot(p, records.map((r, i) => ({ id: `R-${i + 1}`, fingerprint: `f${i}`, read: read(r) })));

const range = { min: 2, max: 8 };
const band = (id: string, lo: number | null, hi: number | null, hours: number | null, over: object = {}) =>
  normalizeBand({ id, name: id, lo, loIncl: false, hi, hiIncl: false, hours, ...over }, range);

/**
 * The storage limits of a United States vaccine label (prescribing information, section 16, 2025): 2 to 8 degrees, do
 * not freeze, 72 hours in total between 8 and 25, and 72 hours in total between 0 and 2.
 */
const label: Profile = {
  product: 'Vaccine from its US label', kind: 'fridge', labelRange: range, version: 1, acceptedBy: 'Q. Person',
  source: 'US prescribing information, section 16, 2025', discard: { below: 0 },
  bands: [band('warm', 8, 25, 72), band('cold', 0, 2, 72), band('hot', 25, null, null, { notAllowed: true })],
};

describe('a published vaccine label as the allowance', () => {
  it('adds the warm time of two shipments against the 72 hours', () => {
    const [a, b] = lot(label, readings(1, [40, 15]), readings(5, [40, 15])).tickets;
    expect(a.verdict.verdict).toBe('release');
    expect(b.verdict.words).toBe('80 of 72 allowed hours used');
    expect(b.verdict.verdict).toBe('hold');
  });
  it('counts the cold side on its own, as the label does', () => {
    const [a, b] = lot(label, readings(1, [40, 15]), readings(5, [40, 1])).tickets;
    expect([a.verdict.verdict, b.verdict.verdict]).toEqual(['release', 'release']);
    expect(b.ledgerAfter).toEqual({ warm: 40, cold: 40 });
  });
  it('rejects a frozen reading', () => {
    expect(lot(label, readings(1, [1, -1])).tickets[0].verdict.verdict).toBe('reject');
  });
});

describe('a limit on one single stretch', () => {
  const p: Profile = { ...label, product: 'With a stretch limit', bands: [band('warm', 8, 25, 72, { maxStretchHours: 6 })] };
  it('releases two short stretches and holds one long one', () => {
    expect(judge({ read: read(readings(1, [4, 15], [2, 5], [4, 15])), profile: p }).verdict.verdict).toBe('release');
    const v = judge({ read: read(readings(1, [8, 15])), profile: p }).verdict;
    expect(v).toMatchObject({ verdict: 'hold', ruleNo: 6, words: 'One stretch of 8 hours between 8 and 25 degrees, longer than the 6 allowed' });
    expect(v.rule).toBe('The profile limits how long one stretch in the band warm may last.');
  });
  it('follows the lot to a later calm record', () => {
    const [, calm] = lot(p, readings(1, [8, 15]), readings(5, [1, 5])).tickets;
    expect(calm.verdict.verdict).toBe('hold');
  });
  it('is applied to a planned trip', () => {
    const l = lot(p, readings(1, [1, 15]));
    expect(lookAhead(l, p, 7, 15)!.verdict).toBe('hold');
    expect(lookAhead(l, p, 5, 15)!.verdict).toBe('release');
  });
  it('lets the agent quote its numbers and nothing else', () => {
    const j = judge({ read: read(readings(1, [8, 15])), profile: p });
    expect(checkNote('Hold. One stretch of 8 hours was longer than the 6 hours allowed.', j, p, { lot: 'L', ticket: 'R-1' })).toEqual({ ok: true });
  });
  it('must be above zero', () => {
    const r = checkProfileProposal({ product: 'x', kind: 'fridge', labelRange: range, source: 's', bands: [{ name: 'warm', lo: 8, hi: 25, hours: 72, notAllowed: false, maxStretchHours: 0 }] });
    expect(!r.ok && r.reasons).toContain('The longest stretch of the band "warm" must be above 0');
  });
  it('is part of rule 6 on the method page', () => {
    expect(VERDICT_RULES.find((r) => r.label === '6c')!.if).toMatch(/One stretch/);
  });
});
