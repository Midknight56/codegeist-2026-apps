import { describe, it, expect } from 'vitest';
import {
  awardStatement, checkStatementText, computeRoll, creditsData, creditsRoll, creditsText, defaultRules, gate, headline,
  itchStatement, licensedLines, reconcileBuild, storeStatement, buildSample, SAMPLE_SPAN, SAMPLE_TODAY,
} from '../src/index';
import { asset, days, person, record } from './helpers';

const span = { from: '2026-01-01', to: '2026-12-31' };
const today = '2026-12-10';
const base = () => record({ reviewStartedOn: '2026-11-01' });

describe('review 1: a false "no AI" is refused even in the fixed sentence, and "0 AI" is no AI', () => {
  const aiShips = record({ assets: [asset({ id: '1', kind: 'art', origin: 'made-ai' })] });
  const aiBehind = record({ assets: [asset({ id: '1', kind: 'art', origin: 'made-ai', ships: 'behind' })] });
  it('refuses the fixed sentence while AI ships, for the store and for the award', () => {
    for (const kind of ['store', 'itch', 'award'] as const) {
      const r = checkStatementText(kind, 'No content made with AI ships in this game.', aiShips, '1');
      expect(r.ok).toBe(false);
    }
    expect(checkStatementText('store', 'No content made with AI ships in this game. All art is handmade.', aiShips, '1').ok).toBe(false);
  });
  it('allows the fixed sentence for the store only when nothing made with AI ships', () => {
    expect(checkStatementText('store', 'No content made with AI ships in this game.', aiBehind, '1').ok).toBe(true);
    expect(checkStatementText('award', 'No content made with AI ships in this game.', aiBehind, '1').ok).toBe(false);
  });
  it('refuses "0 AI" while the record holds AI', () => {
    expect(checkStatementText('store', '0 AI art ships in this game.', aiShips, '1').ok).toBe(false);
  });
});

describe('review 2: a placeholder in an explicit build list is red, also after it was marked removed', () => {
  const rec = () => ({
    ...base(),
    assets: [asset({ id: 'p', file: 'a.png', origin: 'made-ai', placeholder: true, removedInBuild: '0.42' }), asset({ id: 'q', file: 'b.png' })],
    builds: [{ name: '0.41', files: ['a.png', 'b.png'] }, { name: '0.42', files: ['b.png'] }],
  });
  it('gate for build 0.41 is red', () => {
    expect(gate(rec(), { name: '0.41', files: ['a.png', 'b.png'] }, today, span).state).toBe('red');
  });
  it('the headline for a build that holds it counts it', () => {
    expect(headline(rec(), { name: '0.43', files: ['a.png', 'b.png'] }, span).assets).toContain('1 placeholder is still in build 0.43.');
  });
  it('a placeholder that comes back in a later build is not removed any more', () => {
    const next = reconcileBuild(rec(), { name: '0.43', files: ['a.png', 'b.png'] });
    expect(next.assets.find((a) => a.id === 'p')?.removedInBuild).toBeUndefined();
    expect(gate(next, { name: '0.43', files: ['a.png', 'b.png'] }, today, span).state).toBe('red');
  });
  it('without a build list a removed placeholder is still not counted', () => {
    expect(gate(rec(), undefined, today, span).state).toBe('green');
  });
});

describe('review 3: an unknown origin is not an AI claim', () => {
  const rec = record({ assets: [asset({ id: 'u', origin: undefined }), asset({ id: 'h' })] });
  it('says an origin is missing and never claims AI use', () => {
    const a = awardStatement(rec, '1');
    expect(a.lines).toEqual(['1 asset has no recorded origin, so a statement that no AI was used cannot be written.']);
    expect(a.text).not.toMatch(/made or edited with AI/);
    expect(a.noAi).toBe(false);
  });
  it('a placeholder with no known make counts as unknown too', () => {
    const r = record({ assets: [asset({ id: 'p', origin: 'placeholder', placeholder: true })] });
    expect(awardStatement(r, '1').lines[0]).toMatch(/no recorded origin/);
  });
  it('the store statement asks for the missing origin of a shipped asset', () => {
    expect(storeStatement(rec).needs).toEqual(['an origin for 1 asset that ships']);
  });
});

describe('review 5: counts allowed in a statement come from AI assets only', () => {
  it('accepts per build counts of removed AI placeholders', () => {
    const r = record({ assets: [
      asset({ id: 'a', origin: 'made-ai', placeholder: true, removedInBuild: '0.42' }),
      asset({ id: 'b', origin: 'made-ai', placeholder: true, removedInBuild: '0.42' }),
      asset({ id: 'c', origin: 'made-ai', placeholder: true, removedInBuild: '0.43' }),
    ] });
    const text = awardStatement(r, '0.43').text;
    expect(text).toContain('2 AI placeholders were used in development and removed in build 0.42.');
    expect(checkStatementText('award', text, r, '0.43')).toEqual({ ok: true });
  });
  it('a count of behind the scenes assets that are not AI is refused', () => {
    const r = record({ assets: [
      ...Array.from({ length: 5 }, (_, i) => asset({ id: `n${i}`, ships: 'behind' })),
      asset({ id: 'x', origin: 'made-ai' }),
    ] });
    const bad = checkStatementText('award', '5 assets used behind the scenes were made or edited with AI.', r, '1');
    expect(bad.ok).toBe(false);
  });
  it('accepts the award statement the code writes for a mixed record', () => {
    const r = record({ assets: [
      asset({ id: '1', kind: 'art', origin: 'made-ai' }), asset({ id: '2', kind: 'code', origin: 'made-ai' }),
      asset({ id: '3', origin: 'made-ai', ships: 'behind' }), asset({ id: '4', origin: 'made-ai', placeholder: true }),
      asset({ id: '5', origin: 'handmade', history: ['made-ai'] }),
    ] });
    expect(checkStatementText('award', awardStatement(r, '0.5').text, r, '0.5')).toEqual({ ok: true });
  });
});

describe('review 6: the order uses the name that is shown', () => {
  it('sorts by the last name of the wanted name', () => {
    const people = [
      person({ id: 'a', name: 'Jo Smith', wantedName: 'Joanna Alvarez' }),
      person({ id: 'b', name: 'Bo Baker' }),
    ];
    const r = computeRoll(record({ people, work: [...days('a', 40), ...days('b', 40)] }), span);
    expect(r.entries.map((e) => e.id)).toEqual(['a', 'b']);
  });
});

describe('review 7: the lead rule holds for stacked roles too', () => {
  it('strips Lead from every stacked role under half, and keeps it at half or more', () => {
    const p = (frac: number) => person({ id: 'a', roles: ['Lead Artist', 'Lead Animator'], role: 'Lead Artist', leadFraction: frac });
    const low = computeRoll(record({ people: [p(0.2)], work: days('a', 40) }), span).entries[0];
    expect(low.roles).toEqual(['Artist', 'Animator']);
    expect(low.role).toBe('Artist');
    expect(low.lead).toBe(false);
    const high = computeRoll(record({ people: [p(0.8)], work: days('a', 40) }), span).entries[0];
    expect(high.roles).toEqual(['Lead Artist', 'Lead Animator']);
    expect(high.lead).toBe(true);
  });
  it('keeps a title that ends in Lead and says to check it by hand', () => {
    const r = computeRoll(record({ people: [person({ id: 'a', role: 'Audio Lead', leadFraction: 0.1 })], work: days('a', 40) }), span);
    expect(r.entries[0].role).toBe('Audio Lead');
    expect(r.issues.join(' ')).toMatch(/Audio Lead/);
  });
});

describe('review 8: an opt out needs the person\'s own written statement', () => {
  const optOut = (o: Partial<{ on: string; recordedBy: string; statement: string }> = {}) =>
    ({ on: '2026-11-01', recordedBy: 'Producer', statement: 'Email from the person, 2026-10-30', ...o });
  it('counts with a date, a recorder and the statement', () => {
    const r = computeRoll(record({ people: [person({ id: 'a', listed: true, optOut: optOut() })], work: days('a', 40) }), span);
    expect(r.entries).toEqual([]);
    expect(r.optedOut).toEqual(['a']);
  });
  it('does not count without the statement, or with blank text', () => {
    for (const o of [optOut({ statement: '' }), optOut({ statement: '   ' }), optOut({ recordedBy: '  ' }), optOut({ on: ' ' })]) {
      const r = computeRoll(record({ people: [person({ id: 'a', listed: true, optOut: o })], work: days('a', 40) }), span);
      expect(r.entries).toHaveLength(1);
      expect(r.issues.join(' ')).toMatch(/opt out/i);
    }
  });
  it('is ignored with the rule off (rule off)', () => {
    const rules = defaultRules(); rules.optOut.on = false;
    const r = computeRoll(record({ people: [person({ id: 'a', listed: true, optOut: optOut() })], work: days('a', 40), rules }), span);
    expect(r.entries).toHaveLength(1);
    expect(r.optedOut).toEqual([]);
  });
});

describe('review 9: the award line counts what it lists', () => {
  it('lists code in the same count', () => {
    const r = record({ assets: [asset({ id: '1', kind: 'art', origin: 'made-ai' }), asset({ id: '2', kind: 'code', origin: 'made-ai' })] });
    expect(awardStatement(r, '1').lines[0]).toBe('2 assets that ship in the game were made or edited with AI: 1 art, 1 code.');
    const only = record({ assets: [asset({ id: '2', kind: 'code', origin: 'made-ai' })] });
    expect(awardStatement(only, '1').lines[0]).toBe('1 asset that ships in the game was made or edited with AI: 1 code.');
  });
});

describe('review 10: the sample store statement counts only what ships', () => {
  const s = buildSample();
  it('at build 0.41', () => {
    expect(storeStatement(s.record).counts).toEqual({ art: 7, sound: 1, narrative: 0, localization: 0, other: 0 });
  });
  it('at build 0.42, after the placeholders are removed', () => {
    const next = reconcileBuild(s.record, s.builds[1]);
    expect(storeStatement(next).counts).toEqual({ art: 5, sound: 1, narrative: 0, localization: 0, other: 0 });
  });
});

describe('review 12: the AI count follows the origin that counts', () => {
  it('counts a placeholder made with AI', () => {
    const r = { ...base(), assets: [asset({ id: 'p', file: 'a.png', origin: 'placeholder', underlying: 'made-ai' })] };
    expect(headline(r, undefined, span).assets).toContain('1 made or edited with AI');
  });
});

describe('review 13: bought, placeholder and the licence lines', () => {
  it('store statement: a bought asset counts as the seller states', () => {
    const yes = record({ assets: [asset({ id: '1', kind: 'sound', origin: 'bought', sellerStatesAi: true })] });
    const no = record({ assets: [asset({ id: '1', kind: 'sound', origin: 'bought' })] });
    expect(storeStatement(yes).counts.sound).toBe(1);
    expect(storeStatement(no).counts.sound).toBe(0);
  });
  it('store statement: a placeholder made with AI that is still in the build counts', () => {
    const r = record({ assets: [asset({ id: 'p', origin: 'placeholder', underlying: 'made-ai', placeholder: true })] });
    expect(storeStatement(r).counts.art).toBe(1);
    expect(itchStatement(r).tag).toBe(true);
  });
  it('licence credit lines are listed once and not for removed assets', () => {
    const l = { text: 'Pack', creditLine: 'Art by X', requiresCredit: true };
    const r = record({ assets: [
      asset({ id: '1', origin: 'bought', licence: l }), asset({ id: '2', origin: 'bought', licence: l }),
      asset({ id: '3', origin: 'bought', licence: { text: 'Other', creditLine: 'Sound by Y' }, removedInBuild: '0.2' }),
      asset({ id: '4', origin: 'bought', licence: { text: 'Free' } }),
    ] });
    expect(licensedLines(r)).toEqual(['Art by X']);
  });
  it('the credits outputs carry the licence lines', () => {
    const roll = computeRoll(record({ people: [person({ id: 'a', name: 'Bo Alpha', role: 'Artist', discipline: 'Art' })], work: days('a', 40) }), span);
    const lines = ['Art by X'];
    expect(creditsText(roll, lines)).toBe('Art\nBo Alpha, Artist\n\nLicensed material\nArt by X');
    expect(creditsData(roll, lines).licensed).toEqual(lines);
    expect(creditsRoll(roll, lines).slice(-2).map((f) => f.text)).toEqual(['Licensed material', 'Art by X']);
  });
});

describe('the sample is unchanged by the fixes', () => {
  it('still gives red with the two lines at build 0.41', () => {
    const s = buildSample();
    expect(gate(s.record, s.builds[0], SAMPLE_TODAY, SAMPLE_SPAN).summary).toBe('2 placeholders are still in this build. 7 people are missing from the credits.');
  });
});
