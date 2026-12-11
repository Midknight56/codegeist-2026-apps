// The Check screen is read from the top: what runs at install comes first, and one bar says how much is new.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Diff, FirstRun } from '../static/desk/src/App';
import { byRisk, emptyState } from '../static/desk/src/model';

const none = () => {};
const f = (rule: string, extra: object = {}) => ({ id: `${rule}|a.js|1`, rule, severity: 'finding', file: 'a.js', line: 1, text: rule, isNew: true, atInstall: false, ...extra });

describe('the order of findings', () => {
  it('puts what runs at install first, then by how much it can do', () => {
    const list = [f('D1'), f('N1'), f('X1', { atInstall: true }), f('M1'), f('E1', { atInstall: true }), f('I1'), f('K1')];
    expect(byRisk(list).map((x) => x.rule)).toEqual(['K1', 'I1', 'E1', 'X1', 'N1', 'M1', 'D1']);
  });
  it('leaves the list it was given alone', () => {
    const list = [f('D1'), f('K1')];
    byRisk(list);
    expect(list[0].rule).toBe('D1');
  });
});

describe('the count bar', () => {
  const findings = [f('E1', { atInstall: true }), f('N1'), f('X1', { isNew: false })];
  const check = { name: 'x', version: '1.0.1', previousVersion: '1.0.0', noPrevious: false, fingerprint: 'f', findings, counts: { found: 3, newFound: 2, info: 0 }, verdict: { level: 'look', words: 'w' }, line: 'l', notes: [] };
  const out = renderToStaticMarkup(React.createElement(Diff, { check: check as any, state: emptyState(), setError: none, refresh: none as any, setCheck: none, onCheck: none }));
  it('says how many are new, there before and run at install', () => {
    expect(out).toContain('class="countbar"');
    expect(out).toContain('2 new');
    expect(out).toContain('1 there before');
    expect(out).toContain('1 runs at install');
  });
});

describe('the first screen', () => {
  const out = renderToStaticMarkup(React.createElement(FirstRun, { projects: [{ key: 'ITO', name: 'IT' }], busy: false, presentation: false, isAdmin: true, onSample: none, onOwn: none }));
  it('offers the one button before it asks about projects', () => {
    expect(out.indexOf('Create a starter project and load it')).toBeLessThan(out.indexOf('<select'));
    expect(out).toContain('Or use a project you already have');
  });
});
