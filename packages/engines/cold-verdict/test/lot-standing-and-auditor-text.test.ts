// Lot standing and auditor text.
import { describe, it, expect } from 'vitest';
import { buildSample, getLotLedger, judgeData, listLots, lotReport, lotStanding, saveNote, type CvData, type CvStore } from '../src';

const s = buildSample();
function sample(extra: Partial<CvData> = {}): CvData {
  return {
    profile: s.profile, profiles: [s.profile], holds: [], layouts: {}, quality: [],
    tickets: s.tickets.map((t) => ({ id: t.id, summary: t.summary, lot: t.lot, fileName: t.fileName, fingerprint: t.id, product: s.profile.product })),
    files: Object.fromEntries(s.tickets.map((t) => [t.id, t.text])),
    ...extra,
  };
}
const store = (d: CvData): CvStore => ({ data: async () => d, notesOf: async () => ({}), saveNote: async () => {}, proposals: async () => [], saveProposals: async () => {} });
const withBad = () => {
  const d = sample();
  d.tickets.push({ id: 'NWD-104', summary: 'broken', lot: 'L-2291', fileName: 'x.csv', fingerprint: 'x', product: s.profile.product });
  d.files['NWD-104'] = 'nothing,here\n';
  return d;
};

describe('where a lot stands', () => {
  it('counts the excursions of every record', () => {
    const j = judgeData(sample());
    expect(lotStanding(j.lots['L-2291'])).toMatchObject({ verdict: 'hold', excursions: 5, unread: 0, line: '5 excursions. 76 of 72 allowed hours used. Hold for quality.' });
  });
  it('is not hidden behind a record that cannot be read', async () => {
    const d = withBad();
    expect(lotStanding(judgeData(d).lots['L-2291'])).toMatchObject({ verdict: 'hold', unread: 1 });
    expect(await listLots(store(d))).toContain('"verdict":"hold"');
    expect(await getLotLedger(store(d), { lot: 'L-2291' })).toContain('"verdict":"hold"');
  });
});

describe('one text for the auditor of a lot', () => {
  it('holds every shipment, the totals, the allowance and the decisions', () => {
    const d = sample({ holds: [{ ticket: 'NWD-103', status: 'rejected', decidedBy: 'Dana Lee', reason: 'Quarantined', decidedAt: '2026-12-08T10:00:00.000Z' }] });
    const text = lotReport(d, 'L-2291')!;
    for (const part of ['Lot L-2291', 'NWD-101', 'NWD-102', 'NWD-103', '76 of 72 allowed hours', 'version 1', 'SL-0417', 'Rejected by Dana Lee at 2026-12-08 10:00 UTC. Reason: Quarantined', 'The lot was rejected on NWD-103']) expect(text).toContain(part);
    expect(lotReport(d, 'nope')).toBeNull();
  });
});

describe('other ways to say a held lot is fine', () => {
  it('are refused too', async () => {
    for (const t of ['The lot is fit for use.', 'The goods may be shipped.', 'It can be distributed.', 'The product is acceptable.', 'Good to go.']) {
      expect(await saveNote(store(sample()), { ticket: 'NWD-103', text: t }), t).toMatch(/^Not saved\./);
    }
    expect(await saveNote(store(sample()), { ticket: 'NWD-103', text: 'This is a hold. It may not be shipped.' })).toMatch(/^Saved/);
  });
});
