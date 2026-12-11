import { describe, it, expect } from 'vitest';
import { gate, headline } from '../src/index';
import { asset, person, days, record } from './helpers';

const today = '2026-12-10';
const base = () => record({ reviewStartedOn: '2026-11-01', builds: [{ name: '0.41', files: [] }] });
const build = (files: string[]) => ({ name: '0.41', files });
const span = { from: '2026-01-01', to: '2026-12-31' };

describe('gate', () => {
  it('red when a placeholder is in the build', () => {
    const r = { ...base(), assets: [asset({ id: 'p', file: 'a.png', origin: 'made-ai', placeholder: true }), asset({ id: 'q', file: 'b.png' })] };
    const g = gate(r, build(['a.png', 'b.png']), today, span);
    expect(g.state).toBe('red');
    expect(g.reasons).toContainEqual({ level: 'red', code: 'placeholder', text: '1 placeholder is still in this build.', ids: ['p'] });
  });
  it('not red for a placeholder that is not in the build', () => {
    const r = { ...base(), assets: [asset({ id: 'p', file: 'a.png', placeholder: true }), asset({ id: 'q', file: 'b.png' })] };
    expect(gate(r, build(['b.png']), today, span).state).toBe('green');
  });
  it('red when a person is missing', () => {
    const r = { ...base(), people: [person({ id: 'a', listed: false })], work: days('a', 3) };
    const g = gate(r, build([]), today, span);
    expect(g.state).toBe('red');
    expect(g.reasons[0].text).toBe('1 person is missing from the credits.');
  });
  it('red when the 2 week review is not done', () => {
    const r = { ...base(), reviewStartedOn: '2026-12-05' };
    const g = gate(r, build([]), today, span);
    expect(g.state).toBe('red');
    expect(g.reasons[0].code).toBe('review');
  });
  it('amber for a shipped asset with no origin', () => {
    const r = { ...base(), assets: [asset({ id: 'q', file: 'b.png', origin: undefined })] };
    const g = gate(r, build(['b.png']), today, span);
    expect(g.state).toBe('amber');
    expect(g.reasons[0].text).toBe('1 asset in this build has no origin.');
  });
  it('amber for a bought asset with no licence line, or a missing credit line', () => {
    const r = { ...base(), assets: [
      asset({ id: 'a', file: 'a.png', origin: 'bought' }),
      asset({ id: 'b', file: 'b.png', origin: 'bought', licence: { text: 'Pack licence', requiresCredit: true } }),
      asset({ id: 'c', file: 'c.png', origin: 'bought', licence: { text: 'Pack licence', creditLine: 'Art by X', requiresCredit: true } }),
    ] };
    const g = gate(r, build(['a.png', 'b.png', 'c.png']), today, span);
    expect(g.reasons[0]).toMatchObject({ code: 'licence', ids: ['a', 'b'] });
  });
  it('amber for a name without work that is not confirmed', () => {
    const r = { ...base(), people: [person({ id: 'a' })] };
    expect(gate(r, build([]), today, span).reasons[0].code).toBe('name-without-work');
  });
  it('green when none of the above', () => {
    expect(gate({ ...base(), assets: [asset({ id: 'q', file: 'b.png' })] }, build(['b.png']), today, span).state).toBe('green');
  });
  it('red outranks amber and lists every reason, red first', () => {
    const r = { ...base(), assets: [asset({ id: 'q', file: 'b.png', origin: undefined }), asset({ id: 'p', file: 'a.png', placeholder: true })] };
    const g = gate(r, build(['a.png', 'b.png']), today, span);
    expect(g.state).toBe('red');
    expect(g.reasons.map((x) => x.level)).toEqual(['red', 'amber']);
  });
  it('says when the file list has no names we know', () => {
    const r = { ...base(), assets: [asset({ id: 'q', file: 'b.png' })] };
    const g = gate(r, build(['x.bin']), today, span);
    expect(g.error).toBe('This file list has no names we know.');
  });
  it('without a file list it reads the record: assets not removed are in the build', () => {
    const r = { ...base(), assets: [asset({ id: 'p', origin: 'made-ai', placeholder: true })] };
    expect(gate(r, undefined, today, span).state).toBe('red');
  });
});

describe('headline', () => {
  it('writes the two number lines', () => {
    const r = { ...base(),
      assets: [asset({ id: 'p', file: 'a.png', origin: 'made-ai', placeholder: true }), asset({ id: 'q', file: 'b.png', origin: 'made-ai' }), asset({ id: 'z', file: 'z.png' })],
      people: [person({ id: 'a', listed: false, left: 'left' }), person({ id: 'b' })],
      work: [...days('a', 3), ...days('b', 3)] };
    const h = headline(r, build(['a.png', 'b.png', 'z.png']), span);
    expect(h.assets).toBe('3 assets. 2 made or edited with AI. 1 placeholder is still in build 0.41.');
    expect(h.people).toBe('2 people worked on it. The credits list 1. 1 is missing. 1 of them left the studio.');
  });
  it('says the people have not been read, rather than that none are missing, when no person is on the roll', () => {
    const r = { ...base(), assets: [asset({ id: 'z', file: 'z.png', origin: 'handmade' })], people: [], work: [] };
    const h = headline(r, build(['z.png']), span);
    expect(h.people).toBe('People have not been read yet: no one is on the roll, so nothing is said about the credits. Press "Read the work" with a project key.');
    expect(h.people).not.toMatch(/None are missing/);
  });
});
