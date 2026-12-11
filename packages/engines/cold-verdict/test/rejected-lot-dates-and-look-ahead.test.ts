// A rejected lot stays flagged, dates are asked about, honest notes, and tools that find and look ahead.
import { describe, it, expect } from 'vitest';
import {
  buildSample, checkNote, getLotLedger, judgeData, judgeRecord, layoutOf, listHolds, listLots, readLogger, recordText, simulate,
  type CvData, type CvStore,
} from '../src/index';

const s = buildSample();
const data = (): CvData => ({
  profile: s.profile, profiles: [s.profile],
  tickets: s.tickets.map((t) => ({ id: t.id, summary: t.summary, lot: t.lot, fileName: t.fileName, fingerprint: t.id, product: s.profile.product })),
  files: Object.fromEntries(s.tickets.map((t) => [t.id, t.text])), layouts: {}, quality: [],
});
const rejected = (): CvData => ({ ...data(), holds: [{ ticket: 'NWD-103', status: 'rejected', decidedBy: 'Dana Lee', reason: 'Over', decidedOn: '2026-03-20' }] });
const store = (d: CvData): CvStore => ({ data: async () => d, notesOf: async () => ({}), saveNote: async () => {}, proposals: async () => [], saveProposals: async () => {} });

describe('a rejected lot stays flagged', () => {
  it('on every record of the lot', async () => {
    const j = judgeData(rejected());
    expect(j.rejected[s.lot]).toEqual({ ticket: 'NWD-103', by: 'Dana Lee' });
    expect(await judgeRecord(store(rejected()), { ticket: 'NWD-101' })).toContain('lotRejected');
    const f = j.find('NWD-101')!;
    expect(recordText(f.ticket, f.result, s.profile, undefined, j.rejected[s.lot])).toContain(`Lot ${s.lot} was rejected on NWD-103 by Dana Lee`);
  });
});

describe('a date that could be read two ways is asked about', () => {
  const text = ['Date,Time,Temperature (C)', '03/04/2026,08:00,5.0', '03/04/2026,08:30,5.1'].join('\n');
  it('is not guessed', () => {
    const r = readLogger(text);
    expect(r.ok === false && r.code).toBe('date-order');
  });
  it('reads either way once a person says', () => {
    const day = readLogger(text, { dayFirst: true });
    const month = readLogger(text, { dayFirst: false });
    expect(day.ok && new Date(day.readings[0].t).toISOString().slice(0, 10)).toBe('2026-04-03');
    expect(month.ok && new Date(month.readings[0].t).toISOString().slice(0, 10)).toBe('2026-03-04');
    expect(day.ok && layoutOf(day).dayFirst).toBe(true);
  });
});

describe('the lot ledger is found by its number', () => {
  it('when two products share it', async () => {
    const other = { ...s.profile, product: 'Second' };
    const d = data();
    d.profiles = [s.profile, other];
    d.tickets.push({ id: 'REC-9', summary: 'x', lot: s.lot, fileName: 'a.csv', fingerprint: 'z', product: 'Second' });
    d.files['REC-9'] = s.tickets[0].text;
    expect(await getLotLedger(store(d), { lot: s.lot })).toMatch(/Second/);
    expect(await getLotLedger(store(d), { lot: s.lot, product: 'second' })).toContain('REC-9');
  });
});

describe('a note', () => {
  const held = judgeData(data()).find('NWD-103')!.result;
  const released = judgeData(data()).find('NWD-101')!.result;
  it('may not say 40 when no reading was near it', () => {
    expect(checkNote('The load reached 40 degrees.', held, s.profile, {}).ok).toBe(false);
  });
  it('may name the bands of the allowance', () => {
    expect(checkNote('Time in the band above 8 and up to 15 degrees is within the allowance. Release.', released, s.profile, {}).ok).toBe(true);
  });
  it('may tell what a person decided', () => {
    expect(checkNote('The code said hold. A quality person rejected the lot.', held, s.profile, { decision: 'rejected' }).ok).toBe(true);
    expect(checkNote('The lot was released.', held, s.profile, { decision: 'rejected' }).ok).toBe(false);
  });
});

describe('outside tools can find and look ahead', () => {
  it('lists the lots and the holds', async () => {
    expect(await listLots(store(data()))).toContain(s.lot);
    expect(await listHolds(store(data()))).toContain('NWD-103');
    expect(await listHolds(store(rejected()))).not.toContain('"NWD-103"');
  });
  it('says what more warm hours would do to a lot', async () => {
    const calm = data();
    calm.tickets = calm.tickets.slice(0, 2);
    const small = await simulate(store(calm), { lot: s.lot, hours: 2, temperature: 10 });
    expect(small).toContain('release');
    expect(await simulate(store(calm), { lot: s.lot, hours: 40, temperature: 10 })).toContain('hold');
    expect(await simulate(store(calm), { lot: 'none', hours: 1, temperature: 10 })).toMatch(/No records/);
  });
});
