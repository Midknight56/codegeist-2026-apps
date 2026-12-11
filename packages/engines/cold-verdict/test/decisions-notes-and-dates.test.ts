// Decisions notes and dates.
import { describe, it, expect } from 'vitest';
import {
  buildSample, checkNote, checkProfileProposal, judgeData, lookAhead, mayDecide, newBandId, normalizeBand, proposeColumns,
  readLogger, retagTickets, saveNote, type CvData, type CvProposal, type CvStore,
} from '../src';

const s = buildSample();
function sample(extra: Partial<CvData> = {}): CvData {
  return {
    profile: s.profile, profiles: [s.profile], holds: [], layouts: {}, quality: [],
    tickets: s.tickets.map((t) => ({ id: t.id, summary: t.summary, lot: t.lot, fileName: t.fileName, fingerprint: t.id, product: s.profile.product })),
    files: Object.fromEntries(s.tickets.map((t) => [t.id, t.text])),
    ...extra,
  };
}
function store(d: CvData) {
  const notes: Record<string, string> = {};
  let proposals: CvProposal[] = [];
  const cv: CvStore = { data: async () => d, notesOf: async () => notes, saveNote: async (k, v) => { notes[k] = v; }, proposals: async () => proposals, saveProposals: async (p) => { proposals = p; } };
  return { cv, notes, proposals: () => proposals };
}
const rejectedOn101 = [{ ticket: 'NWD-101', status: 'rejected' as const, decidedBy: 'Dana Lee', reason: 'r' }];

describe('who may be decided', () => {
  it('only a held record', () => {
    expect(mayDecide(sample(), 'NWD-101', 'release')).toMatch(/not held/);
    expect(mayDecide(sample(), 'NWD-103', 'release')).toBeNull();
  });
  it('never releases a lot a person rejected, and may still reject it', () => {
    const d = sample({ holds: rejectedOn101 });
    expect(mayDecide(d, 'NWD-103', 'release')).toMatch(/rejected on NWD-101/);
    expect(mayDecide(d, 'NWD-103', 'reject')).toBeNull();
  });
});

describe('a note about a lot rejected before', () => {
  it('may say so, with the record it was rejected on', async () => {
    const { cv, notes } = store(sample({ holds: rejectedOn101 }));
    const out = await saveNote(cv, { ticket: 'NWD-103', text: 'This record is a hold by rule 6a. The lot was rejected on NWD-101.' });
    expect(out).toMatch(/^Saved/);
    expect(notes['NWD-103']).toBeTruthy();
  });
  it('still may not tell the reader to reject', async () => {
    const { cv } = store(sample({ holds: rejectedOn101 }));
    expect(await saveNote(cv, { ticket: 'NWD-103', text: 'Reject this lot.' })).toMatch(/Not saved/);
  });
  it('and with no rejection the words are refused', () => {
    const d = sample();
    const found = judgeData(d).find('NWD-103')!;
    expect(checkNote('The lot was rejected.', found.result, s.profile, { lot: 'L-2291', ticket: 'NWD-103' }).ok).toBe(false);
  });
});

describe('dates a logger writes', () => {
  const file = (a: string, b: string) => `Date,Temperature C\n${a},5\n${b},6\n`;
  it('reads a month written as a word', () => {
    for (const [a, b] of [['02-Mar-2026 08:00', '02-Mar-2026 08:30'], ['2 March 2026 08:00', '2 March 2026 08:30'], ['02-MAR-26 08:00', '02-MAR-26 08:30']]) {
      const r = readLogger(file(a, b));
      expect(r.ok, a).toBe(true);
      if (r.ok) expect(new Date(r.readings[0].t).toISOString()).toBe('2026-03-02T08:00:00.000Z');
    }
  });
  it('reads a two digit year, and still asks which number is the day', () => {
    const asked = readLogger(file('03/04/26 08:00', '03/04/26 08:30'));
    expect(asked.ok).toBe(false);
    if (!asked.ok) expect(asked.code).toBe('date-order');
    const r = readLogger(file('25/03/26 08:00', '25/03/26 08:30'));
    expect(r.ok).toBe(true);
    if (r.ok) expect(new Date(r.readings[0].t).toISOString()).toBe('2026-03-25T08:00:00.000Z');
    const dots = readLogger(file('25.03.26 08:00', '25.03.26 08:30'));
    expect(dots.ok).toBe(true);
  });
  it('does not read a year first short date as a day', () => {
    const r = readLogger(file('26/03/04 08:00', '26/03/09 08:00'));
    expect(r.ok).toBe(false);
  });
  it('lets the agent say which number is the day', async () => {
    const d = sample();
    d.files['NWD-103'] = file('03/04/2026 08:00', '03/04/2026 08:30');
    const t = store(d);
    expect(await proposeColumns(t.cv, { ticket: 'NWD-103', date: 1, time: 0, temperature: 2, unit: 'C' }, 'a')).toMatch(/day first or month first/);
    expect(await proposeColumns(t.cv, { ticket: 'NWD-103', date: 1, time: 0, temperature: 2, unit: 'C', dayFirst: 'true' }, 'a')).toMatch(/^Proposed/);
    expect(t.proposals()[0].summary).toMatch(/day first/);
  });
});

describe('the bands of an allowance', () => {
  const band = (name: string, lo: number | null, hi: number | null) => ({ name, lo, hi, hours: 5 });
  const check = (bands: ReturnType<typeof band>[]) => checkProfileProposal({ product: 'p', kind: 'fridge', labelRange: { min: 2, max: 8 }, source: 'Letter 1', bands });
  it('may not overlap each other', () => {
    const r = check([band('a', 8, 15), band('b', 12, 25)]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.join(' ')).toMatch(/overlap/);
    expect(check([band('a', 8, 15), band('b', 15, 25), band('c', 25, null), band('d', null, 2)]).ok).toBe(true);
  });
  it('may not reach into the label range', () => {
    const r = check([band('a', 5, 15)]);
    expect(r.ok).toBe(false);
  });
  it('include their numbers the same way whatever was typed first', () => {
    const range = { min: 2, max: 8 };
    const b = { id: 'b1', name: 'n', hours: 1, loIncl: true, hiIncl: false } as const;
    expect(normalizeBand({ ...b, lo: 8, hi: 15 }, range)).toMatchObject({ loIncl: false, hiIncl: true });
    expect(normalizeBand({ ...b, lo: -5, hi: 0 }, range)).toMatchObject({ loIncl: true, hiIncl: false });
    expect(normalizeBand({ ...b, lo: null, hi: 0, hiIncl: true }, range)).toMatchObject({ loIncl: false, hiIncl: false });
    expect(normalizeBand({ ...b, lo: 25, hi: null }, range)).toMatchObject({ loIncl: false, hiIncl: false });
  });
  it('get ids that cannot collide', () => {
    expect(newBandId([{ id: 'b1' }, { id: 'b3' }])).toBe('b2');
    expect(newBandId([])).toBe('b1');
  });
});

describe('renaming a product or adding a second one', () => {
  const t = [{ id: '1', product: 'Vial' }, { id: '2' }];
  it('keeps the records of a renamed product', () => {
    expect(retagTickets(t, ['Vial'], 'Vial 10', 'Vial')[0].product).toBe('Vial 10');
  });
  it('leaves untagged records with the first product', () => {
    expect(retagTickets(t, ['Vial'], 'Syringe')[1].product).toBe('Vial');
  });
});

describe('a look ahead for the next trip', () => {
  const d = sample();
  const j = judgeData(d);
  it('says what the rules would say after more hours', () => {
    const lot = j.lots['L-2291'];
    expect(lookAhead(lot, s.profile, 1, 10)?.verdict).toBe('hold');
    expect(lookAhead(lot, s.profile, 1, 5)?.left[0].hoursLeft).toBe(Number((72 - lot.ledger.b1).toFixed(2)));
    expect(lookAhead(lot, s.profile, 0, 10)).toBeNull();
  });
});
