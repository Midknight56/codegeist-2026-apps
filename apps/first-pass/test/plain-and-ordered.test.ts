// A stale answer says both dates, a rule that judges from words says so, the build screen says what to do first, and the
// first screen shows the link is not about ads only.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GUESSES, RULES, staleAnswers } from '@cg/engine-first-pass';
import { FirstRun } from '../static/desk/src/App';
import { staleLines, staleWords } from '../static/desk/src/model';

const none = () => {};

describe('a stale answer', () => {
  const stale = staleAnswers(
    { 'apple.thirdPartyLogin': { value: false, answeredAt: '2026-11-08T10:00:00Z', version: '2.4.0' } },
    [{ key: 'PG-9', summary: 'Add social sign in', versions: ['2.4.0'], done: true, resolvedAt: '2026-11-28T10:00:00Z', tags: ['sign-in'] }] as any,
  );
  it('happens for sign in as it does for ads', () => {
    expect(stale.map((s) => s.because.key)).toEqual(['PG-9']);
  });
  it('says when it was answered and when the work finished', () => {
    const line = staleLines(stale)[0];
    expect(staleWords(line)).toBe('answered 8 Nov 2026, finished 28 Nov 2026');
  });
});

describe('rules that judge from words or program text', () => {
  it('are named, and each is a rule', () => {
    expect([...GUESSES].sort()).toEqual(['A1', 'A11', 'A3', 'A4', 'A5', 'A6', 'G3', 'I3', 'K2', 'K6', 'M1']);
    for (const id of GUESSES) expect(RULES.some((r) => r.id === id), id).toBe(true);
  });
});

describe('Apple rules and rejections', () => {
  it('ten of twelve carry what Apple writes in a rejection, so a pasted one lands on its rule', () => {
    const apple = RULES.filter((r) => r.store === 'apple');
    expect(apple).toHaveLength(12);
    expect(apple.filter((r) => r.cites?.length)).toHaveLength(10);
  });
});

describe('the first screen', () => {
  const out = renderToStaticMarkup(React.createElement(FirstRun, { canAdmin: true, onSample: none, onOwn: none, busy: false, presentation: false }));
  it('shows that sign in and tracking work the same way', () => {
    expect(out).toContain('that goes for ads, tracking and sign in');
  });
  it('says nothing leaves with the build file itself', () => {
    expect(out).toContain('Your build file stays in your browser.');
    expect(out).not.toContain('Nothing leaves your browser');
  });
});
