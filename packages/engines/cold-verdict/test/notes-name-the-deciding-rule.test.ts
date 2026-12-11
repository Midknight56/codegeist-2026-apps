// Notes name the deciding rule.
import { describe, it, expect } from 'vitest';
import { buildSample, checkNote, getLotLedger, judge, judgeRecord, judgeLot, parseBands, proposeProfile, readLogger, saveNote, type CvData, type CvProposal, type CvStore } from '../src/index';

const sample = buildSample();
function data(over: Partial<CvData> = {}): CvData {
  return {
    profile: sample.profile, layouts: {}, quality: ['Quality lead'],
    tickets: sample.tickets.map((t) => ({ id: t.id, summary: t.summary, lot: t.lot, fileName: t.fileName, fingerprint: t.id })),
    files: Object.fromEntries(sample.tickets.map((t) => [t.id, t.text])), ...over,
  };
}
function memory(d: CvData): CvStore & { props: CvProposal[] } {
  const s = { props: [] as CvProposal[], async data() { return d; }, async notesOf() { return {}; }, async saveNote() {}, async proposals() { return s.props; }, async saveProposals(p: CvProposal[]) { s.props = p; } };
  return s;
}
const lot = () => judgeLot(sample.profile, sample.tickets.map((t) => ({ id: t.id, fingerprint: t.id, read: readLogger(t.text) })));
const t3 = () => lot().tickets[2];
const known = { lot: 'L-2291', ticket: 'NWD-103' };

describe('review 9.2: a note names the rule that decided, and no other', () => {
  it('refuses another rule number, and a condition of another rule', () => {
    for (const text of ['Hold under Rule 2 (no allowance on file).', 'Hold under Rule 3 (discard rule met).', 'Hold: 40 minutes above 25 degrees, which this product does not allow.', 'Hold, the profile says discard.']) {
      expect(checkNote(text, t3(), sample.profile, known).ok, text).toBe(false);
    }
  });
  it('accepts the deciding rule', () => {
    expect(checkNote('Hold under rule 6a: 76 of 72 allowed hours used.', t3(), sample.profile, known)).toEqual({ ok: true });
  });
  it('refuses the bare number when the rule has a part: write the exact label (blind round 13)', () => {
    const r = checkNote('Hold under rule 6: 76 of 72 allowed hours used.', t3(), sample.profile, known);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.reasons.join(' ')).toMatch(/rule 6a/);
    expect(checkNote('Hold under rule 6b: 76 of 72 allowed hours used.', t3(), sample.profile, known).ok).toBe(false);
  });
  it('the result the agent reads names only the exact label, never the bare number of a part', async () => {
    const out = JSON.parse(await judgeRecord(memory(data()), { ticket: 'NWD-103' }));
    expect(out.ruleLabel).toBe('6a');
    expect(out.ruleNo).toBeUndefined();
  });
  it('refuses a source that the profile does not hold, in any shape', () => {
    for (const text of ['Hold, per SOP 2026.', 'Hold, per STABILITY-0417.', 'Hold, per FDA guidance.']) {
      expect(checkNote(text, t3(), sample.profile, known).ok, text).toBe(false);
    }
    expect(checkNote('Hold, per Maker\'s stability letter SL-0417.', t3(), sample.profile, known).ok).toBe(true);
  });
});

describe('review 9.3: only numbers of the code\'s result are allowed', () => {
  // the label range written as a range, and the version of the allowance, are facts and pass (blind round 2)
  it('refuses 0, and a number of the label range used as if it were a result', () => {
    for (const text of ['Lot L-2291 used 0 of 72 allowed hours. Hold.', 'Peak was 2 degrees. Hold.', 'The lot reached 999 hours. Hold.']) {
      expect(checkNote(text, t3(), sample.profile, known).ok, text).toBe(false);
    }
  });
  it('still accepts the lot and ticket numbers and the source as written', () => {
    expect(checkNote('Ticket NWD-103 of lot L-2291 holds. 76 of 72 allowed hours used, per SL-0417.', t3(), sample.profile, known).ok).toBe(true);
  });
  it('refuses a claim of safe, approved or passed on a hold', () => {
    for (const text of ['Hold, but safe to ship.', 'The lot is approved. Hold.', 'The lot passed. Hold.']) {
      expect(checkNote(text, t3(), sample.profile, known).ok, text).toBe(false);
    }
  });
  it('the note saved through the action is checked the same way', async () => {
    expect(await saveNote(memory(data()), { ticket: 'NWD-103', text: 'Hold under Rule 3.' })).toMatch(/^Not saved\./);
    expect(await saveNote(memory(data()), { ticket: 'NWD-103', text: 'Hold under rule 6a. 76 of 72 allowed hours used.' })).toMatch(/^Saved\./);
    expect(await saveNote(memory(data()), { ticket: 'NWD-103', text: 'Hold under rule 6. 76 of 72 allowed hours used.' })).toMatch(/^Not saved\./);
  });
  it('a note on a ticket whose rule text holds 30 minutes may say 30', () => {
    const readings = [...sample.tickets.slice(0, 0)];
    void readings;
    const text = ['Date,Time,Temperature (C)', '2026-03-01,08:00,5.0', '2026-03-01,08:10,5.0', '2026-03-01,08:20,5.0', '2026-03-01,09:20,5.0', '2026-03-01,09:30,5.0'].join('\n');
    const j = judge({ read: readLogger(text), profile: sample.profile });
    expect(j.verdict.ruleNo).toBe(5);
    expect(checkNote('Hold under rule 5: more than 30 minutes with no readings.', j, sample.profile, known).ok).toBe(true);
  });
});

describe('review 9.4: a negative number of hours is not a number of hours', () => {
  it('parses -10 hours as negative and the proposal is refused', async () => {
    expect(parseBands('above 8 up to 15 degrees: -10 hours').bands[0].hours).toBe(-10);
    const r = await proposeProfile(memory(data()), { product: 'P', kind: 'fridge', rangeMin: 2, rangeMax: 8, source: 'Letter SL-1', bands: 'above 8 up to 15 degrees: -10 hours' }, 'a');
    expect(r).toMatch(/^Not saved\./);
  });
  it('two hour values on one line are not read', () => {
    expect(parseBands('above 8 up to 15 degrees: 72 hours or 12 hours').problems.length).toBe(1);
  });
});

describe('review 9.5: a discard rule is a real number or nothing', () => {
  const base = { product: 'P', kind: 'fridge', rangeMin: 2, rangeMax: 8, source: 'Letter SL-1', bands: 'above 8 up to 15 degrees: 72 hours' };
  it('refuses null, text and NaN, and treats an empty one as not set', async () => {
    for (const bad of [Number.NaN, 'abc' as unknown as number, Infinity]) {
      expect(await proposeProfile(memory(data()), { ...base, discardBelow: bad }, 'a'), String(bad)).toMatch(/^Not saved\. .*discard/i);
    }
    const st = memory(data());
    expect(await proposeProfile(st, { ...base, discardBelow: null as unknown as number, discardAbove: '' as unknown as number }, 'a')).toMatch(/^Proposed\./);
    expect((st.props[0].value as { discard: unknown }).discard).toBeNull();
  });
  it('keeps a real number', async () => {
    const st = memory(data());
    await proposeProfile(st, { ...base, discardBelow: -1 }, 'a');
    expect((st.props[0].value as { discard: { below: number } }).discard.below).toBe(-1);
  });
});

describe('review 9.6: the ledger of a profile that is not accepted says so', () => {
  it('gives no bands and no allowance when nobody accepted it, or it has no source', async () => {
    for (const profile of [{ ...sample.profile, acceptedBy: undefined }, { ...sample.profile, source: ' ' }]) {
      const out = JSON.parse(await getLotLedger(memory(data({ profile })), { lot: 'L-2291' }));
      expect(out.bands).toEqual([]);
      expect(out.allowance).toEqual({ accepted: false });
    }
  });
  it('gives the bands of an accepted profile', async () => {
    const out = JSON.parse(await getLotLedger(memory(data()), { lot: 'L-2291' }));
    expect(out.bands[0]).toMatchObject({ used: 76, allowed: 72 });
    expect(out.allowance).toMatchObject({ source: sample.profile.source });
  });
});
