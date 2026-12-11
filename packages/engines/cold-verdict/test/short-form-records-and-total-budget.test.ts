// Short form records and total budget.
import { describe, it, expect } from 'vitest';
import {
  buildSample, checkProfileProposal, digestOf, judgeData, lookAhead, peekFile, saveNote, strings, VERDICT_RULES,
  type CvData, type CvProposal, type CvStore, type Profile,
} from '../src';

const s = buildSample();
function sample(profile: Profile = s.profile): CvData {
  return {
    profile, profiles: [profile], holds: [], layouts: {}, quality: [],
    tickets: s.tickets.map((t) => ({ id: t.id, summary: t.summary, lot: t.lot, fileName: t.fileName, fingerprint: t.id, product: profile.product })),
    files: Object.fromEntries(s.tickets.map((t) => [t.id, t.text])),
  };
}

describe('a record judged from its short form', () => {
  it('gives the same verdicts, lines and lot totals as from the whole file', () => {
    const full = sample();
    const short: CvData = { ...full, files: {}, digests: Object.fromEntries(full.tickets.map((t) => [t.id, digestOf(full, t)])) };
    const a = judgeData(full);
    const b = judgeData(short);
    for (const t of full.tickets) expect(b.find(t.id)?.result).toEqual(a.find(t.id)?.result);
    expect(b.lots['L-2291'].ledger).toEqual(a.lots['L-2291'].ledger);
    expect(JSON.stringify(short.digests).length).toBeLessThan(JSON.stringify(full.files).length / 5);
  });
  it('the agent still reads the columns of one file when it asks', async () => {
    const full = sample();
    const short: CvData = { ...full, files: {}, digests: {} };
    const store: CvStore = { data: async () => short, notesOf: async () => ({}), saveNote: async () => {}, proposals: async () => [] as CvProposal[], saveProposals: async () => {}, fileOf: async (id) => full.files[id] };
    expect(await peekFile(store, { ticket: 'NWD-101' })).toMatch(/Temperature/);
  });
});

describe('one budget over all bands together', () => {
  // 76 hours above 8, allowed 72 in that band; a wider band allowance with a total cap shows the cap alone
  const wide = (totalHours?: number): Profile => ({ ...s.profile, totalHours, bands: s.profile.bands.map((b) => (b.id === 'b1' ? { ...b, hours: 100 } : b)) });
  it('releases without a total and holds with one', () => {
    expect(judgeData(sample(wide())).find('NWD-103')?.result.verdict.verdict).toBe('release');
    const r = judgeData(sample(wide(70))).find('NWD-103')!.result;
    expect(r.verdict).toMatchObject({ verdict: 'hold', ruleNo: 6 });
    expect(r.numberLine).toMatch(/76 of 70 allowed hours outside the range used/);
  });
  it('counts hours of every band toward it', () => {
    const lot = judgeData(sample(wide(80))).lots['L-2291'];
    const ahead = lookAhead(lot, wide(80), 5, 20)!;
    expect(ahead.verdict).toBe('hold');
    expect(ahead.left.find((x) => x.band === 'all bands together')?.hoursLeft).toBeLessThan(0);
  });
  it('says so in a release that is close to it', () => {
    expect(judgeData(sample(wide(80))).find('NWD-103')!.result.numberLine).toMatch(/76 of 80 allowed hours outside the range used. 4 hours left/);
  });
  it('is a number above 0, and the rules say it', () => {
    const p = { product: 'p', kind: 'fridge', labelRange: { min: 2, max: 8 }, source: 'L1', bands: [{ name: 'a', lo: 8, hi: null, hours: 5 }] };
    expect(checkProfileProposal({ ...p, totalHours: -1 }).ok).toBe(false);
    expect(checkProfileProposal({ ...p, totalHours: 4 }).ok).toBe(true);
    expect(VERDICT_RULES.find((r) => r.label === '6b')!.if).toMatch(/all bands together/);
  });
});

describe('a note the check refuses', () => {
  it('is kept with the words of the refusal', async () => {
    const kept: { ticket: string; text: string; answer: string }[] = [];
    const store: CvStore = { data: async () => sample(), notesOf: async () => ({}), saveNote: async () => {}, proposals: async () => [], saveProposals: async () => {}, saveRefusal: async (ticket, r) => { kept.push({ ticket, ...r }); } };
    const out = await saveNote(store, { ticket: 'NWD-103', text: 'The lot may be released.' });
    expect(kept).toEqual([{ ticket: 'NWD-103', text: 'The lot may be released.', answer: out }]);
    expect(out).toMatch(/^Not saved\./);
  });
});

describe('the method page', () => {
  it('gives the heat formula as the code computes it, weighted by time', () => {
    for (const quiet of [false, true]) expect(strings(quiet).methodHeat).toMatch(/time each reading stands for/);
  });
});
