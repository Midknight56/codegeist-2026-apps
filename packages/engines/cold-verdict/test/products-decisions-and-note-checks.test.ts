// Several products, human decisions everywhere, honest note checks, a record to hand over.
import { describe, it, expect } from 'vitest';
import {
  buildSample, checkNote, holdWorkItem, judgeData, judgeRecord, getLotLedger, productProfile, profileFor, recordText, saveNote,
  type CvData, type CvStore, type Profile,
} from '../src/index';

const s = buildSample();
const frozen: Profile = { ...s.profile, product: 'Frozen reagent', kind: 'frozen', labelRange: { min: -25, max: -15 }, bands: [{ id: 'f1', name: 'above -15 and up to 8 degrees', lo: -15, loIncl: false, hi: 8, hiIncl: true, hours: 5 }], discard: null, source: 'Letter FR-1, 1 Jan 2026' };
const base = (): CvData => ({
  profile: s.profile, profiles: [s.profile, frozen],
  tickets: s.tickets.map((t) => ({ id: t.id, summary: t.summary, lot: t.lot, fileName: t.fileName, fingerprint: t.id, product: s.profile.product })),
  files: Object.fromEntries(s.tickets.map((t) => [t.id, t.text])), layouts: {}, quality: [],
});
const storeOf = (d: CvData, notes: Record<string, string> = {}): CvStore => ({ data: async () => d, notesOf: async () => notes, saveNote: async (id, t) => { notes[id] = t; }, proposals: async () => [], saveProposals: async () => {} });

describe('more than one product', () => {
  it('judges each ticket by the allowance of its own product', () => {
    const d = base();
    d.tickets.push({ id: 'REC-9', summary: 'x', lot: 'F-1', fileName: 'a.csv', fingerprint: 'z', product: 'Frozen reagent' });
    d.files['REC-9'] = s.tickets[0].text;
    expect(profileFor(d, d.tickets[0])?.product).toBe(s.profile.product);
    expect(profileFor(d, d.tickets[3])?.product).toBe('Frozen reagent');
    expect(judgeData(d).find('REC-9')!.result.verdict.verdict).toBe('hold');
    expect(judgeData(d).find('NWD-101')!.result.verdict.verdict).toBe('release');
  });
  it('holds a ticket whose product has no allowance, and answers for each product by name', async () => {
    const d = base();
    d.tickets[0].product = 'Unknown thing';
    expect(profileFor(d, d.tickets[0])).toBeNull();
    expect(await productProfile(storeOf(base()), { product: 'frozen reagent' })).toContain('FR-1');
  });
  it('keeps two products apart when they use the same lot number', () => {
    const d = base();
    d.tickets.push({ id: 'REC-9', summary: 'x', lot: s.lot, fileName: 'a.csv', fingerprint: 'z', product: 'Frozen reagent' });
    d.files['REC-9'] = s.tickets[0].text;
    expect(Object.keys(judgeData(d).lots).sort()).toEqual([`${s.lot} (${s.profile.product})`, `${s.lot} (Frozen reagent)`].sort());
  });
});

describe('what a person decided is told everywhere', () => {
  const decided = (): CvData => ({ ...base(), holds: [{ ticket: 'NWD-103', status: 'released', decidedBy: 'Dana Lee', reason: 'Stability data covers it', decidedOn: '2026-03-20' }] });
  it('in the answers of the chat agent and outside tools', async () => {
    const one = JSON.parse(await judgeRecord(storeOf(decided()), { ticket: 'NWD-103' }));
    expect(one.verdict ?? one.fields?.verdict).toBeDefined();
    expect(JSON.stringify(one)).toContain('Dana Lee');
    expect(await getLotLedger(storeOf(decided()), { lot: s.lot })).toContain('Dana Lee');
  });
  it('and in a record that can be handed to an auditor', () => {
    const d = decided();
    const f = judgeData(d).find('NWD-103')!;
    const text = recordText(f.ticket, f.result, profileFor(d, f.ticket), d.holds![0]);
    for (const part of ['NWD-103', s.lot, 'Rule 6', 'SL-0417', 'Released by Dana Lee', 'Stability data covers it']) expect(text).toContain(part);
  });
});

describe('a deviation note is refused only for what is wrong', () => {
  const f = judgeData(base()).find('NWD-103')!;
  const ok = (text: string) => checkNote(text, f.result, s.profile, { lot: s.lot, ticket: 'NWD-103' });
  it('takes "do not release" on a held lot', () => {
    expect(ok('Hold for quality. Do not release lot L-2291 until quality decides.').ok).toBe(true);
  });
  it('takes the dates of the excursions and of the source', () => {
    const day = new Date(f.result.analysis!.excursions[0].start).toISOString().slice(0, 10);
    expect(ok(`Hold for quality. First excursion on ${day}. Source dated 3 Feb 2026.`).ok).toBe(true);
  });
  it('still refuses a release word, a made up date and a made up number', () => {
    expect(ok('Release the lot.').ok).toBe(false);
    expect(ok('Hold. The excursion was on 2020-01-01.').ok).toBe(false);
    expect(ok('Hold. The peak was 99 degrees.').ok).toBe(false);
  });
  it('refuses "do not release" on a released lot', () => {
    const r = judgeData(base()).find('NWD-101')!;
    expect(checkNote('Do not release.', r.result, s.profile, { lot: s.lot, ticket: 'NWD-101' }).ok).toBe(false);
  });
  it('saves a note checked against the ticket product', async () => {
    const notes: Record<string, string> = {};
    expect(await saveNote(storeOf(base(), notes), { ticket: 'NWD-103', text: 'Hold for quality. Do not release.' })).toContain('Saved');
  });
});

describe('a hold becomes a Jira work item', () => {
  it('says the ticket, the lot, the numbers and the rule', () => {
    const f = judgeData(base()).find('NWD-103')!;
    const w = holdWorkItem(f.ticket, f.result);
    expect(w.summary).toBe(`Hold to decide: NWD-103, lot ${s.lot}`);
    expect(w.lines.join(' ')).toContain('76 of 72');
    expect(w.lines.join(' ')).toContain('Rule 6');
  });
});
