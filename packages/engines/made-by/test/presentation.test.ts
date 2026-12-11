import { describe, it, expect } from 'vitest';
import {
  awardStatement, buildSample, computeRoll, creditsText, gate, getGate, headline, itchStatement, leaks, OUTSIDE_NAMES, SAMPLE_SPAN,
  SAMPLE_TODAY, SAMPLE_WORDS, storeStatement, strings, whoIsMissing, releaseGate, assetOrigin, type ActionStore,
} from '../src/index';

describe('Presentation view', () => {
  it('lists the outside names and the sample words', () => {
    expect(OUTSIDE_NAMES).toEqual(expect.arrayContaining(['Jira', 'Confluence', 'Rovo', 'Atlassian', 'Steam', 'itch', 'IGDA', 'Unity', 'Unreal']));
    expect(SAMPLE_WORDS).toEqual(expect.arrayContaining(['sample', 'made up', 'fake', 'simulated']));
  });
  it('with it on, no screen string holds an outside name or a sample word', () => {
    for (const [k, v] of Object.entries(strings(true))) {
      const text = typeof v === 'function' ? (v as (n: string) => string)('0.42') : v;
      expect(leaks(text), `strings(true).${k}`).toEqual([]);
    }
  });
  it('with it off the first run says the game is made up, and the words change when it is on', () => {
    expect(strings(false).firstRunNote).toContain('made up');
    expect(strings(true).firstRunNote).not.toBe(strings(false).firstRunNote);
  });
  it('the numbers do not change: the same text is built in both settings', () => {
    const s = buildSample();
    expect(headline(s.record, s.builds[0], SAMPLE_SPAN).assets).toBe('214 assets. 12 made or edited with AI. 2 placeholders are still in build 0.41.');
  });
  it('nothing the engine writes from the sample holds an outside name or a sample word', async () => {
    const s = buildSample();
    const roll = computeRoll({ ...s.record, people: s.record.people.map((p) => ({ ...p, listed: true })) }, SAMPLE_SPAN);
    const g = gate(s.record, s.builds[0], SAMPLE_TODAY, SAMPLE_SPAN);
    const store: ActionStore = {
      record: async () => s.record, saveRecord: async () => undefined, proposals: async () => [], saveProposals: async () => undefined,
      statements: async () => ({}), saveStatements: async () => undefined,
    };
    const all = [
      storeStatement(s.record).text, itchStatement(s.record).sentence, awardStatement(s.record, '0.41').text, creditsText(roll),
      g.summary, ...g.reasons.map((r) => r.text), headline(s.record, s.builds[0], SAMPLE_SPAN).people,
      await getGate(store, { build: '0.41' }, SAMPLE_TODAY), await releaseGate(store, { build: '0.41' }, SAMPLE_TODAY),
      await whoIsMissing(store, {}), await assetOrigin(store, { asset: 'ui/menu_bg_temp.png' }),
      JSON.stringify(s.record.assets.map((a) => [a.name, a.file])), JSON.stringify(s.record.people.map((p) => [p.name, p.role, p.discipline])),
    ].join('\n');
    expect(leaks(all)).toEqual([]);
  });
  it('leaks finds a name whatever its case', () => {
    expect(leaks('Made in JIRA with a Sample game')).toEqual(['Jira', 'sample']);
  });
});
