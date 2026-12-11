// Big files kept, bands edited truthfully, true notes taken, what was judged at the decision, a look into a file.
import { describe, it, expect } from 'vitest';
import {
  buildSample, checkNote, editBandHi, holdWorkItem, judgeData, packText, peekFile, profileFor, recordText, snapshotOf, strings, unpackText,
  PACK_FROM, type Band, type CvData, type CvStore,
} from '../src/index';

const s = buildSample();
const data = (): CvData => ({
  profile: s.profile, profiles: [s.profile],
  tickets: s.tickets.map((t) => ({ id: t.id, summary: t.summary, lot: t.lot, fileName: t.fileName, fingerprint: t.id, product: s.profile.product })),
  files: Object.fromEntries(s.tickets.map((t) => [t.id, t.text])), layouts: {}, quality: [],
});

describe('a large logger file is squeezed and kept whole', () => {
  const big = 'Date,Time,Temp C\n' + Array.from({ length: 30000 }, (_, i) => `2026-04-${String(1 + Math.floor(i / 1440)).padStart(2, '0')},${String(Math.floor((i % 1440) / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')},${(4 + (i % 7) / 10).toFixed(1)}`).join('\n');
  it('comes back exactly, and fits one stored value', async () => {
    expect(big.length).toBeGreaterThan(PACK_FROM);
    const packed = await packText(big);
    expect(packed.length).toBeLessThan(220_000);
    expect(await unpackText(packed)).toBe(big);
  });
  it('leaves a small file as it is', async () => {
    expect(await packText('a,b\n1,2')).toBe('a,b\n1,2');
    expect(await unpackText('a,b\n1,2')).toBe('a,b\n1,2');
  });
});

describe('editing the upper end of a band keeps what the band means', () => {
  const cold: Band = { id: 'c', name: 'below 0', lo: null, loIncl: false, hi: 0, hiIncl: false, hours: 1 };
  const open: Band = { id: 'h', name: 'above 8', lo: 8, loIncl: false, hi: null, hiIncl: false, hours: 1 };
  it('keeps "below 0" below 0', () => { expect(editBandHi(cold, -1).hiIncl).toBe(false); });
  it('makes a new "up to" include its number', () => { expect(editBandHi(open, 15).hiIncl).toBe(true); });
});

describe('a true note is not refused', () => {
  const product = { ...s.profile, product: 'Vaccine 10 mL' };
  const f = judgeData({ ...data(), profile: product, profiles: [product], tickets: data().tickets.map((t) => ({ ...t, product: product.product })) }).find('NWD-103')!;
  const ok = (text: string) => checkNote(text, f.result, product, { lot: s.lot, ticket: 'NWD-103' });
  it('names the product, the label range and the version of the allowance', () => {
    expect(ok('Vaccine 10 mL is labelled 2 to 8 degrees. Allowance version 1 was used.')).toEqual({ ok: true });
  });
  it('says how far over the allowance the lot is', () => {
    const b = product.bands.find((x) => x.hours !== null && (f.result.ledgerAfter[x.id] ?? 0) > x.hours)!;
    const over = Number(((f.result.ledgerAfter[b.id] ?? 0) - (b.hours as number)).toFixed(2));
    expect(ok(`The lot is ${over} hours over.`)).toEqual({ ok: true });
  });
  it('asks a person to release or reject', () => { expect(ok('A quality person must now release or reject the lot.')).toEqual({ ok: true }); });
  it('still refuses a number that is nowhere', () => { expect(ok('The lot was out for 999 hours.').ok).toBe(false); });
});

describe('a decision keeps what was judged at that moment', () => {
  it('so a later change of the allowance does not rewrite it', () => {
    const d = data();
    const f = judgeData(d).find('NWD-103')!;
    const judged = snapshotOf(f.result, profileFor(d, f.ticket));
    const loose = { ...s.profile, version: 2, bands: s.profile.bands.map((b) => (b.hours === null ? b : { ...b, hours: 9999 })) };
    const after = judgeData({ ...d, profile: loose, profiles: [loose] }).find('NWD-103')!;
    expect(after.result.verdict.verdict).toBe('release');
    const text = recordText(f.ticket, after.result, loose, { ticket: 'NWD-103', status: 'rejected', decidedBy: 'Dana Lee', reason: 'r', judged });
    expect(text).toContain('When it was decided: hold');
    expect(text).toContain('version 1');
  });
});

describe('the agent can look into a file it has to map', () => {
  const store = (d: CvData): CvStore => ({ data: async () => d, notesOf: async () => ({}), saveNote: async () => {}, proposals: async () => [], saveProposals: async () => {} });
  it('gives the column names and the first rows', async () => {
    const out = JSON.stringify(JSON.parse(await peekFile(store(data()), { ticket: 'NWD-101' })));
    expect(out).toContain('columns');
    expect(out).toContain('rows');
  });
});

describe('words', () => {
  it('claim no page', () => { expect(strings(true).removedHint).not.toMatch(/page/i); });
  it('name a team on the work item when one is chosen', () => {
    const f = judgeData(data()).find('NWD-103')!;
    expect(holdWorkItem(f.ticket, f.result, 'Quality').lines.join(' ')).toContain('For the team Quality.');
  });
});
