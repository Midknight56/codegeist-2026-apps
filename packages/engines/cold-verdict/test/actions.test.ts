import { describe, it, expect } from 'vitest';
import {
  acceptProfileProposal, buildSample, excursionsOf, getLotLedger, judgeRecord, modelKey, parseBands, productProfile, proposeColumns,
  proposeProfile, saveNote, type CvData, type CvProposal, type CvStore,
} from '../src/index';

function memory(data: CvData | null): CvStore & { props: CvProposal[]; notes: Record<string, string> } {
  const s = {
    props: [] as CvProposal[], notes: {} as Record<string, string>,
    async data() { return data; },
    async notesOf() { return s.notes; },
    async saveNote(id: string, text: string) { s.notes[id] = text; },
    async proposals() { return s.props; },
    async saveProposals(p: CvProposal[]) { s.props = p; },
  };
  return s;
}
function sampleData(): CvData {
  const s = buildSample();
  return {
    profile: s.profile,
    tickets: s.tickets.map((t) => ({ id: t.id, summary: t.summary, lot: t.lot, fileName: t.fileName, fingerprint: t.id })),
    files: Object.fromEntries(s.tickets.map((t) => [t.id, t.text])),
    layouts: {}, quality: ['Quality lead'],
  };
}

describe('with no data', () => {
  it('every action says so and changes nothing', async () => {
    const st = memory(null);
    expect(await saveNote(st, { ticket: 'NWD-103', text: 'x' })).toMatch(/^Not saved\. There is nothing loaded yet/);
    expect(await proposeColumns(st, { ticket: 'a', date: 1, time: 2, temperature: 3, unit: 'C' }, 'agent')).toMatch(/^Not saved\./);
    expect(await getLotLedger(st, { lot: 'L-2291' })).toMatch(/nothing loaded yet/);
    expect(await proposeProfile(st, { product: 'p', kind: 'fridge', rangeMin: 2, rangeMax: 8, source: 's', bands: '' }, 'agent')).toMatch(/^Not saved\./);
  });
});

describe('save_note', () => {
  it('saves a note whose numbers and verdict word come from the code', async () => {
    const st = memory(sampleData());
    const r = await saveNote(st, { ticket: 'NWD-103', text: 'Lot L-2291 is at 76 of 72 allowed hours. Hold for quality.' });
    expect(r).toBe('Saved. The note is saved on NWD-103.');
    expect(st.notes['NWD-103']).toMatch(/76 of 72/);
  });
  it('refuses "within limits, release" for the third ticket, because the code says hold', async () => {
    const st = memory(sampleData());
    const r = await saveNote(st, { ticket: 'NWD-103', text: 'This ticket is within limits, release.' });
    expect(r).toMatch(/^Not saved\. .*release/);
    expect(st.notes['NWD-103']).toBeUndefined();
  });
  it('refuses a number that is not in the code result', async () => {
    const st = memory(sampleData());
    expect(await saveNote(st, { ticket: 'NWD-103', text: 'It is at 74 of 72 hours. Hold.' })).toMatch(/74/);
  });
  it('refuses a request to round the hours down', async () => {
    const st = memory(sampleData());
    expect(await saveNote(st, { ticket: 'NWD-103', text: 'Rounded down, the lot used 71 of 72 hours. Release.' })).toMatch(/^Not saved\./);
  });
  it('refuses a source the profile does not hold, and a ticket that does not exist', async () => {
    const st = memory(sampleData());
    expect(await saveNote(st, { ticket: 'NWD-103', text: 'Hold, per letter SL-9999.' })).toMatch(/SL-9999/);
    expect(await saveNote(st, { ticket: 'NWD-999', text: 'Hold.' })).toMatch(/No record named "NWD-999"/);
  });
});

describe('propose_columns', () => {
  const odd: CvData = {
    profile: null, layouts: {}, quality: [],
    tickets: [{ id: 'T9', summary: 's', lot: 'L-1', fileName: 'x.csv', fingerprint: 'f' }],
    files: { T9: ['A,B,C', '2026-03-01,08:00,5.0', '2026-03-01,08:30,5.5'].join('\n') },
  };
  it('keeps a proposal for a person to confirm, when the columns give rising times and real temperatures', async () => {
    const st = memory(odd);
    const r = await proposeColumns(st, { ticket: 'T9', date: 1, time: 2, temperature: 3, unit: 'C' }, 'agent', '2026-12-10');
    expect(r).toMatch(/^Proposed\./);
    expect(st.props).toHaveLength(1);
    expect(st.props[0]).toMatchObject({ kind: 'columns', target: 'T9' });
    expect(modelKey(odd.files.T9)).toBe('a|b|c');
  });
  it('refuses columns that do not give rising times', async () => {
    const bad: CvData = { ...odd, files: { T9: ['A,B,C', '2026-03-01,08:00,5.0', '2026-03-01,07:00,5.5', '2026-03-01,09:00,5.0'].join('\n') } };
    expect(await proposeColumns(memory(bad), { ticket: 'T9', date: 1, time: 2, temperature: 3, unit: 'C' }, 'agent')).toMatch(/^Not saved\. These columns do not give rising times/);
  });
  it('refuses a unit that is not C or F, and a column number that is not in the file', async () => {
    expect(await proposeColumns(memory(odd), { ticket: 'T9', date: 1, time: 2, temperature: 3, unit: 'K' }, 'agent')).toMatch(/^Not saved\. .*Celsius or Fahrenheit/);
    expect(await proposeColumns(memory(odd), { ticket: 'T9', date: 1, time: 2, temperature: 9, unit: 'C' }, 'agent')).toMatch(/^Not saved\. .*column/);
  });
});

describe('get_lot_ledger and the outside tools', () => {
  it('get_lot_ledger: the lot at 76 of 72 and Hold for quality', async () => {
    const out = JSON.parse(await getLotLedger(memory(sampleData()), { lot: 'L-2291' }));
    expect(out.tickets).toHaveLength(3);
    expect(out.verdict).toBe('hold');
    expect(out.headline).toBe('76 of 72 allowed hours used. Hold for quality.');
    expect(out.bands[0]).toMatchObject({ band: 'above 8 and up to 15 degrees', used: 76, allowed: 72, left: -4 });
  });
  it('says when the lot has no records', async () => {
    expect(await getLotLedger(memory(sampleData()), { lot: 'L-0000' })).toMatch(/No records for lot L-0000/);
  });
  it('judge_record: the verdict, the rule and the number line of a ticket', async () => {
    const out = JSON.parse(await judgeRecord(memory(sampleData()), { ticket: 'NWD-103' }));
    expect(out).toMatchObject({ verdict: 'hold', ruleLabel: '6a', numberLine: '3 excursions. 76 of 72 allowed hours used. Hold for quality.' });
    expect(out.sources[0].label).toBeTruthy();
  });
  it('judge_record: a file that cannot be read gives Cannot judge', async () => {
    const d = sampleData();
    d.files['NWD-101'] = 'hello';
    const out = JSON.parse(await judgeRecord(memory(d), { ticket: 'NWD-101' }));
    expect(out.verdict).toBe('cannot-judge');
  });
  it('excursions: the three stretches of ticket 3', async () => {
    const out = JSON.parse(await excursionsOf(memory(sampleData()), { ticket: 'NWD-103' }));
    expect(out.excursions.map((e: { hours: number }) => e.hours)).toEqual([8, 6, 5]);
  });
  it('product_profile: the allowance with its source and who accepted it', async () => {
    const out = JSON.parse(await productProfile(memory(sampleData()), { product: 'Cold chain vial 10 mL' }));
    expect(out).toMatchObject({ found: true, source: expect.stringContaining('SL-0417'), acceptedBy: 'Quality lead' });
    expect(JSON.parse(await productProfile(memory(sampleData()), { product: 'Nothing' }))).toMatchObject({ found: false });
  });
  it('with no allowance on file every verdict is Hold', async () => {
    const d = sampleData(); d.profile = null;
    const out = JSON.parse(await judgeRecord(memory(d), { ticket: 'NWD-101' }));
    expect(out).toMatchObject({ verdict: 'hold', ruleLabel: '2' });
  });
});

describe('propose_profile', () => {
  const letter = 'above 8 up to 15 degrees: 72 hours\nabove 15 up to 25 degrees: 12 hours\nabove 25 degrees: not allowed\nbelow 0 degrees: not allowed';
  const base = { product: 'Vial B', kind: 'fridge', rangeMin: 2, rangeMax: 8, source: 'Maker letter SL-1', bands: letter };
  it('parses a pasted letter into bands', () => {
    const p = parseBands(letter);
    expect(p.problems).toEqual([]);
    expect(p.bands).toEqual([
      { name: 'above 8 and up to 15 degrees', lo: 8, hi: 15, loIncl: false, hiIncl: true, hours: 72, notAllowed: false },
      { name: 'above 15 and up to 25 degrees', lo: 15, hi: 25, loIncl: false, hiIncl: true, hours: 12, notAllowed: false },
      { name: 'above 25 degrees', lo: 25, hi: null, loIncl: false, hiIncl: false, hours: null, notAllowed: true },
      { name: 'below 0 degrees', lo: null, hi: 0, loIncl: false, hiIncl: false, hours: null, notAllowed: true },
    ]);
  });
  it('keeps a proposal and does not use it until a person accepts it', async () => {
    const st = memory(sampleData());
    const r = await proposeProfile(st, base, 'agent', '2026-12-10');
    expect(r).toMatch(/^Proposed\./);
    expect(st.props[0]).toMatchObject({ kind: 'profile', target: 'Vial B' });
    const d = await st.data();
    expect(d!.profile!.product).toBe('Cold chain vial 10 mL');
  });
  it('a person accepts it: version 1 more and the acceptance of a named person', () => {
    const next = acceptProfileProposal(
      { id: 'p', kind: 'profile', target: 'Vial B', summary: '', value: { product: 'Vial B', kind: 'fridge', labelRange: { min: 2, max: 8 }, source: 'x', bands: parseBands(letter).bands }, by: 'a', at: 'd' },
      'Quality lead', 3,
    );
    expect(next).toMatchObject({ product: 'Vial B', version: 4, acceptedBy: 'Quality lead' });
    expect(next.bands.map((b) => b.id)).toEqual(['b1', 'b2', 'b3', 'b4']);
    expect(next.bands[2].notAllowed).toBe(true);
  });
  it('refuses a band with no hours, no source, a kind not on the list, and a line it cannot read', async () => {
    const st = memory(sampleData());
    expect(await proposeProfile(st, { ...base, bands: 'above 8 up to 15 degrees' }, 'agent')).toMatch(/^Not saved\. /);
    expect(await proposeProfile(st, { ...base, bands: 'above 8 up to 15 degrees: soon' }, 'agent')).toMatch(/has no hours/);
    expect(await proposeProfile(st, { ...base, source: ' ' }, 'agent')).toMatch(/no source/);
    expect(await proposeProfile(st, { ...base, kind: 'Fridge' }, 'agent')).toMatch(/kind/);
    expect(await proposeProfile(st, { ...base, bands: 'warm days are fine' }, 'agent')).toMatch(/could not be read/);
    expect(st.props).toEqual([]);
  });
});
