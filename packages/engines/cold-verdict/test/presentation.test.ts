import { describe, it, expect } from 'vitest';
import {
  buildSample, excursionsOf, getLotLedger, HEAT_NOTE, judgeLot, judgeRecord, leaks, OUTSIDE_NAMES, productProfile, readLogger, SAMPLE_WORDS,
  strings, VERDICT_RULES, type CvData, type CvStore, type ReadResult,
} from '../src/index';

describe('Presentation view', () => {
  it('lists the outside names and the sample words', () => {
    expect(OUTSIDE_NAMES).toEqual(expect.arrayContaining(['Health Canada', 'WHO', 'IQVIA', 'Jira', 'Rovo', 'GUI-0069']));
    expect(SAMPLE_WORDS).toEqual(expect.arrayContaining(['sample', 'made up', 'fake', 'simulated']));
  });
  it('with it on, no screen string holds an outside name or a sample word', () => {
    const s = strings(true);
    for (const [k, v] of Object.entries(s)) {
      const text = Array.isArray(v) ? v.join('\n') : v;
      expect(leaks(text), `strings(true).${k}`).toEqual([]);
    }
  });
  it('with it off the full words are there', () => {
    const s = strings(false);
    expect(s.heatNote).toBe(HEAT_NOTE);
    expect(s.heatNote).toContain('Health Canada');
    expect(s.sources.join(' ')).toContain('WHO');
    expect(s.loadSample).toBe('Load lot L-2291');
  });
  it('the plain words keep the same meaning: the same number of sources, and the same quotes', () => {
    expect(strings(true).sources).toHaveLength(strings(false).sources.length);
    expect(strings(true).sources[0]).toContain('All excursions must be investigated');
  });
  it('nothing the engine writes from the sample holds an outside name or a sample word, except the heat note that the setting swaps', async () => {
    const s = buildSample();
    const data: CvData = {
      profile: s.profile, layouts: {}, quality: ['Quality lead'],
      tickets: s.tickets.map((t) => ({ id: t.id, summary: t.summary, lot: t.lot, fileName: t.fileName, fingerprint: t.id })),
      files: Object.fromEntries(s.tickets.map((t) => [t.id, t.text])),
    };
    const store: CvStore = { data: async () => data, notesOf: async () => ({}), saveNote: async () => undefined, proposals: async () => [], saveProposals: async () => undefined };
    const reads = s.tickets.map((t) => readLogger(t.text) as ReadResult);
    const lot = judgeLot(s.profile, s.tickets.map((t, i) => ({ id: t.id, fingerprint: t.id, read: reads[i] })));
    const all = [
      ...lot.tickets.flatMap((t) => [t.verdict.words, t.verdict.rule, t.verdict.headline, t.numberLine]),
      VERDICT_RULES.map((r) => `${r.if} ${r.verdict}`).join(' '),
      await getLotLedger(store, { lot: 'L-2291' }), await judgeRecord(store, { ticket: 'NWD-103' }), await excursionsOf(store, { ticket: 'NWD-103' }),
      await productProfile(store, { product: s.profile.product }), JSON.stringify(s.tickets.map((t) => [t.id, t.summary, t.fileName])), s.company,
    ].join('\n');
    expect(leaks(all)).toEqual([]);
  });
  it('leaks finds a name whatever its case', () => {
    expect(leaks('Per HEALTH CANADA, a Sample lot')).toEqual(['Health Canada', 'sample']);
  });
});
