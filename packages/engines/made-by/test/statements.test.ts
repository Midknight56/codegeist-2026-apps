import { describe, it, expect } from 'vitest';
import { storeStatement, itchStatement, awardStatement, noAiClaimAllowed, countsAsAi, everAi } from '../src/index';
import { asset, record } from './helpers';

describe('what counts as AI', () => {
  it('made and edited with AI count, handmade and algorithm do not', () => {
    expect(countsAsAi(asset({ id: 'a', origin: 'made-ai' }))).toBe(true);
    expect(countsAsAi(asset({ id: 'a', origin: 'edited-ai' }))).toBe(true);
    expect(countsAsAi(asset({ id: 'a', origin: 'handmade' }))).toBe(false);
    expect(countsAsAi(asset({ id: 'a', origin: 'algorithm' }))).toBe(false);
  });
  it('a bought asset counts as the seller states', () => {
    expect(countsAsAi(asset({ id: 'a', origin: 'bought', sellerStatesAi: true }))).toBe(true);
    expect(countsAsAi(asset({ id: 'a', origin: 'bought' }))).toBe(false);
  });
  it('a placeholder counts through what it is made with', () => {
    expect(countsAsAi(asset({ id: 'a', origin: 'placeholder', underlying: 'made-ai' }))).toBe(true);
  });
  it('an asset that once had an AI origin ever had AI', () => {
    expect(everAi(asset({ id: 'a', origin: 'handmade', history: ['made-ai'] }))).toBe(true);
  });
});

describe('store statement', () => {
  const rec = record({
    assets: [
      asset({ id: '1', kind: 'art', origin: 'made-ai' }),
      asset({ id: '2', kind: 'art', origin: 'edited-ai' }),
      asset({ id: '3', kind: 'sound', origin: 'made-ai' }),
      asset({ id: '4', kind: 'art', origin: 'made-ai', ships: 'behind' }),
      asset({ id: '5', kind: 'art', origin: 'algorithm' }),
      asset({ id: '6', kind: 'narrative', origin: 'handmade' }),
    ],
  });
  it('lists AI content that ships, by kind', () => {
    const s = storeStatement(rec);
    expect(s.text).toBe('AI content that ships in this game: 2 art, 1 sound.');
    expect(s.counts).toEqual({ art: 2, sound: 1, narrative: 0, localization: 0, other: 0 });
  });
  it('with the ships switch ignored the behind the scenes asset is counted (rule off)', () => {
    expect(storeStatement(rec, { respectShipsSwitch: false }).counts.art).toBe(3);
  });
  it('says so when nothing AI ships, and never says "no generative AI" when AI was ever used', () => {
    const r = record({ assets: [asset({ id: '4', origin: 'made-ai', ships: 'behind' })] });
    const s = storeStatement(r);
    expect(s.text).toBe('No content made with AI ships in this game.');
    expect(s.text.toLowerCase()).not.toContain('generative');
  });
  it('a removed placeholder does not ship', () => {
    const r = record({ assets: [asset({ id: 'p', origin: 'made-ai', placeholder: true, removedInBuild: '0.42' })] });
    expect(storeStatement(r).counts.art).toBe(0);
  });
  it('asks for guardrail text when the game makes content while it runs, and never writes one', () => {
    const r = record({ generatesAtRuntime: true });
    const s = storeStatement(r);
    expect(s.needs).toEqual(['guardrail text']);
    expect(s.text).not.toMatch(/guardrail/i);
    const s2 = storeStatement({ ...r, guardrailText: 'Players cannot type free text.' });
    expect(s2.needs).toEqual([]);
    expect(s2.text).toContain('Players cannot type free text.');
  });
  it('notes that code made with AI is not part of the statement', () => {
    const r = record({ assets: [asset({ id: 'c', kind: 'code', origin: 'made-ai' })] });
    const s = storeStatement(r);
    expect(s.notes.join(' ')).toMatch(/code/i);
    expect(s.counts.other).toBe(0);
  });
});

describe('indie page statement', () => {
  it('tag yes with a sentence when AI ships', () => {
    const r = record({ assets: [asset({ id: '1', kind: 'sound', origin: 'made-ai' })] });
    expect(itchStatement(r)).toEqual({ tag: true, sentence: 'Made with AI: 1 sound.' });
  });
  it('tag no when only behind the scenes', () => {
    const r = record({ assets: [asset({ id: '1', origin: 'made-ai', ships: 'behind' })] });
    const s = itchStatement(r);
    expect(s.tag).toBe(false);
    expect(s.sentence).toBe('No content made with AI ships in this game.');
  });
  it('says no generative AI only when none was ever used', () => {
    expect(itchStatement(record({ assets: [asset({ id: '1' })] })).sentence).toBe('No generative AI was used in this game.');
  });
});

describe('award statement', () => {
  it('writes "no generative AI" only when no asset ever had an AI origin', () => {
    const r = record({ assets: [asset({ id: '1' }), asset({ id: '2', origin: 'algorithm' })] });
    expect(noAiClaimAllowed(r)).toBe(true);
    expect(awardStatement(r, '0.42').text).toBe('No generative AI was used in this game.');
  });
  it('placeholders count as AI use, even removed ones', () => {
    const r = record({
      assets: [
        asset({ id: 'p1', origin: 'made-ai', placeholder: true, removedInBuild: '0.42' }),
        asset({ id: 'p2', origin: 'made-ai', placeholder: true, removedInBuild: '0.42' }),
        asset({ id: 'x' }),
      ],
    });
    expect(noAiClaimAllowed(r)).toBe(false);
    const a = awardStatement(r, '0.42');
    expect(a.lines).toEqual(['2 AI placeholders were used in development and removed in build 0.42.']);
  });
  it('a replaced asset (history) still blocks the no AI claim', () => {
    const r = record({ assets: [asset({ id: 'x', origin: 'handmade', history: ['made-ai'] })] });
    expect(noAiClaimAllowed(r)).toBe(false);
  });
  it('lists shipped, behind the scenes and still present placeholders in separate lines', () => {
    const r = record({
      assets: [
        asset({ id: '1', kind: 'art', origin: 'made-ai' }),
        asset({ id: '2', kind: 'sound', origin: 'edited-ai' }),
        asset({ id: '3', origin: 'made-ai', ships: 'behind' }),
        asset({ id: '4', origin: 'made-ai', placeholder: true }),
      ],
    });
    const a = awardStatement(r, '0.41');
    expect(a.lines).toEqual([
      '3 assets that ship in the game were made or edited with AI: 2 art, 1 sound.',
      '1 asset used behind the scenes was made or edited with AI.',
      '1 AI placeholder is still in build 0.41.',
    ]);
  });
});
