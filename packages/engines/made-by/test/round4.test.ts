// Builds and statements: an asset gone from a newer build, statements about the chosen build, a rewrite after the record
// changed, and the filter chips on Assets.
import { describe, it, expect } from 'vitest';
import {
  awardStatement, buildSample, checkStatementText, countsAsAi, isPlaceholder, matchesChip, reconcileBuild, shippedAi, staleReasons, storeStatement,
  type GameRecord,
} from '../src';

const sample = () => buildSample();
const next = (): GameRecord => { const s = sample(); return reconcileBuild(s.record, s.builds[1]); };

describe('an asset gone from a newer build', () => {
  const gone = () => {
    const s = sample();
    const ai = s.record.assets.find((a) => countsAsAi(a) && !isPlaceholder(a) && a.ships === 'ships' && a.file && s.builds[0].files.includes(a.file))!;
    const files = s.builds[1].files.filter((f) => f !== ai.file);
    return { ai, before: reconcileBuild(s.record, s.builds[1]), after: reconcileBuild(s.record, { name: '0.43', files }) };
  };
  it('is no longer said to ship, placeholder or not', () => {
    const { ai, before, after } = gone();
    expect(after.assets.find((a) => a.id === ai.id)?.removedInBuild).toBe('0.43');
    expect(shippedAi(after).length).toBe(shippedAi(before).length - 1);
  });
  it('is still told in the award statement', () => {
    const { after } = gone();
    expect(awardStatement(after, '0.43').text).toMatch(/1 asset made or edited with AI was removed in build 0\.43\./);
  });
  it('comes back when a later build has it again', () => {
    const { ai, after } = gone();
    const back = reconcileBuild(after, { name: '0.44', files: sample().builds[0].files });
    expect(back.assets.find((a) => a.id === ai.id)?.removedInBuild).toBeUndefined();
  });
});

describe('the statements speak about the chosen build', () => {
  it('the old build still holds its placeholders', () => {
    const r = next();
    const old = shippedAi(r, { build: '0.41' }).length;
    const now = shippedAi(r, { build: '0.42' }).length;
    expect(old).toBeGreaterThan(now);
    expect(storeStatement(r, { build: '0.41' }).text).not.toBe(storeStatement(r, { build: '0.42' }).text);
    expect(awardStatement(r, '0.41').text).toMatch(/placeholders are still in build 0\.41/);
    expect(awardStatement(r, '0.42').text).toMatch(/removed in build 0\.42/);
  });
  it('an asset no build list ever named still counts, so nothing is understated', () => {
    const r = next();
    const logged: GameRecord = { ...r, assets: [...r.assets, { id: 'A900', name: 'New sky', file: 'art/new_sky.png', kind: 'art', origin: 'made-ai', ships: 'ships' }] };
    expect(shippedAi(logged, { build: '0.42' }).length).toBe(shippedAi(r, { build: '0.42' }).length + 1);
  });
});

describe('a rewritten statement after the record changed', () => {
  it('is said to be out of date', () => {
    const r = next();
    const text = storeStatement(r, { build: '0.42' }).text;
    expect(checkStatementText('store', text, r, '0.42').ok).toBe(true);
    expect(staleReasons('store', text, r, '0.42')).toEqual([]);
    const more: GameRecord = { ...r, assets: [...r.assets, { id: 'A901', name: 'Hum', file: 'sound/hum.wav', kind: 'sound', origin: 'made-ai', ships: 'ships' }] };
    expect(staleReasons('store', text, more, '0.42').length).toBeGreaterThan(0);
  });
});

describe('the filter chips on Assets', () => {
  it('origins add up to all, and a replaced placeholder is not one to replace', () => {
    const r = next();
    const chips = ['handmade', 'bought', 'edited-ai', 'made-ai', 'algorithm', 'none'] as const;
    expect(chips.reduce((n, c) => n + r.assets.filter((a) => matchesChip(a, c)).length, 0)).toBe(r.assets.length);
    expect(r.assets.filter((a) => matchesChip(a, 'placeholder'))).toHaveLength(0);
    expect(sample().record.assets.filter((a) => matchesChip(a, 'placeholder'))).toHaveLength(2);
  });
});
