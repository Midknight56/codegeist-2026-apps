// A record with no origins must not read as a clean result. "0 made or edited with AI. No placeholders" beside files whose origin
// nobody recorded is true only because nobody said. And the files nobody recorded lead the CHECK list, ahead of the credit reasons.
import { describe, expect, it } from 'vitest';
import { defaultRules, gate, headline, type Asset, type GameRecord } from '../src';

const span = { from: '2026-01-01', to: '2026-12-31' };
const asset = (id: string, origin?: Asset['origin']): Asset => ({ id, name: `${id}.png`, file: `${id}.png`, kind: 'art', ships: 'ships', ...(origin ? { origin } : {}) });
const record = (assets: Asset[], warnReview = false): GameRecord => ({
  game: 'G', assets, people: [], work: [], builds: [], disciplineOrder: [],
  rules: { ...defaultRules(), review: { on: warnReview, days: 14, warnOnly: true } },
});

describe('the number line when origins are not recorded', () => {
  it('says nothing about AI when no asset has an origin', () => {
    const line = headline(record([asset('a'), asset('b')]), { name: '7', files: ['a.png', 'b.png'] }, span).assets;
    expect(line).toBe('2 assets. None has an origin recorded, so nothing is said about AI. No asset is marked as a placeholder in build 7.');
    expect(line).not.toContain('0 made or edited with AI');
  });
  it('gives both numbers when only some have an origin', () => {
    expect(headline(record([asset('a', 'handmade'), asset('b', 'made-ai'), asset('c')]), { name: '7', files: [] }, span).assets)
      .toBe('3 assets. 1 made or edited with AI, 1 with no origin recorded. No asset is marked as a placeholder in build 7.');
  });
  it('keeps the plain line when every asset has an origin', () => {
    expect(headline(record([asset('a', 'handmade')]), { name: '7', files: ['a.png'] }, span).assets)
      .toBe('1 asset. 0 made or edited with AI. No placeholders are in build 7.');
  });
});

describe('the order of a CHECK list', () => {
  it('puts the files nobody recorded first, then the missing origins, and the credit review after them', () => {
    const r = gate(record([asset('a')], true), { name: '7', files: ['a.png', 'new.png'] }, '2026-12-09', span);
    expect(r.state).toBe('amber');
    expect(r.reasons.map((x) => x.code)).toEqual(['untracked', 'no-origin', 'review']);
    expect(r.summary.startsWith('1 file in this build is not in the record.')).toBe(true);
  });
});

describe('a line says nothing about what is not there', () => {
  it('with no assets, it says only that', () => {
    expect(headline(record([]), undefined, span).assets).toBe('No assets are on the record yet.');
  });
  it('does not count people who left when none of the missing did', () => {
    const r: GameRecord = { ...record([]), people: [{ id: 'P1', name: 'A', role: 'Team member', discipline: 'Other', group: 'creative-technical', listed: false, accountId: 'a' }], work: [{ personId: 'P1', date: '2026-03-01', source: 'items' }] };
    expect(headline(r, undefined, span).people).toBe('1 person worked on it. The credits list 0. 1 is missing.');
  });
});

describe('a rule of more than one day is said beside the missing number', () => {
  it('names the days, so the numbers can be read', () => {
    const person = (n: number) => ({ id: `P${n}`, name: `A${n}`, role: 'Team member', discipline: 'Other', group: 'creative-technical' as const, listed: false, accountId: `a${n}` });
    const days = (id: string, n: number) => Array.from({ length: n }, (_x, i) => ({ personId: id, date: `2026-03-${String(i + 1).padStart(2, '0')}`, source: 'items' as const }));
    const base = record([]);
    const r: GameRecord = { ...base, people: [person(1), person(2)], work: [...days('P1', 5), ...days('P2', 1)], rules: { ...base.rules, whoIsCredited: { on: true, minDays: 3 } } };
    expect(headline(r, undefined, span).people).toBe('2 people worked on it. The credits list 0. 1 with 3 days of work or more is missing.');
  });
});
