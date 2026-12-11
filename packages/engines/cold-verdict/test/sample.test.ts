import { describe, it, expect } from 'vitest';
import { buildSample, judgeLot, readLogger, SAMPLE_LOT } from '../src/index';

describe('Northway Pharma Distribution sample (plan section 13)', () => {
  const s = buildSample();
  const read = (text: string) => {
    const r = readLogger(text);
    if (!r.ok) throw new Error(r.reason);
    return r;
  };
  const lot = judgeLot(s.profile, s.tickets.map((t) => ({ id: t.id, fingerprint: t.id, read: read(t.text) })));

  it('is lot L-2291 with three tickets and three logger files in three layouts', () => {
    expect(s.lot).toBe(SAMPLE_LOT);
    expect(SAMPLE_LOT).toBe('L-2291');
    expect(s.tickets).toHaveLength(3);
    const layouts = s.tickets.map((t) => { const r = read(t.text); return r.delimiter + ':' + r.columns.join('|'); });
    expect(new Set(layouts).size).toBe(3);
  });
  it('ticket 1: one red zone, 26 of 72 allowed hours used, Release', () => {
    expect(lot.tickets[0].analysis!.excursions).toHaveLength(1);
    expect(lot.tickets[0].verdict.headline).toBe('26 of 72 allowed hours used. 46 hours left. Release.');
  });
  it('ticket 2: 57 of 72 allowed hours used, 15 hours left, Release', () => {
    expect(lot.tickets[1].verdict.headline).toBe('57 of 72 allowed hours used. 15 hours left. Release.');
  });
  it('ticket 3: 3 excursions, 76 of 72 allowed hours used, Hold for quality, with the rule', () => {
    expect(lot.tickets[2].numberLine).toBe('3 excursions. 76 of 72 allowed hours used. Hold for quality.');
    expect(lot.tickets[2].verdict.rule).toBe("The lot's total in the band above 8 and up to 15 degrees is over its allowance.");
  });
  it('ticket 3 supporting numbers: no reading above 40, the heat figure greyed with its note', () => {
    const a = lot.tickets[2].analysis!;
    expect(a.above40).toBe(0);
    expect(a.heat.greyed).toBe(true);
    expect(a.heat.note).toMatch(/may not be appropriate/);
  });
  it('without the allowance every verdict is Hold, no allowance on file', () => {
    const none = judgeLot(null, s.tickets.map((t) => ({ id: t.id, fingerprint: t.id, read: read(t.text) })));
    expect(none.tickets.map((t) => t.verdict.verdict)).toEqual(['hold', 'hold', 'hold']);
    expect(none.tickets[0].verdict.words).toBe('No allowance on file for this product');
  });
  it('the profile carries its source and the figure of 35 billion appears nowhere', () => {
    expect(s.profile.source).toMatch(/SL-0417/);
    const all = JSON.stringify(s) + JSON.stringify(lot);
    expect(all).not.toMatch(/35 billion|\$35|35,000,000,000/i);
  });
  it('no brand names in the sample', () => {
    const all = JSON.stringify(s).toLowerCase();
    for (const w of ['jira', 'confluence', 'sensitech', 'berlinger', 'testo', 'iqvia']) expect(all).not.toContain(w);
  });
});
