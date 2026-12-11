// One button stands out on the first screen, an update with nothing new says so, and a place is written with one pair of brackets.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Diff, FirstRun, PanelView } from '../static/desk/src/App';
import { emptyState } from '../static/desk/src/model';

const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};

describe('the first screen before a project is chosen', () => {
  const first = (isAdmin: boolean) => draw(FirstRun, { projects: [{ key: 'ITO', name: 'IT' }], busy: false, presentation: false, isAdmin, onSample: none, onOwn: none });
  it('leads an administrator to the one button that works', () => {
    const out = first(true);
    expect(out.match(/class="primary"/g)).toHaveLength(1);
    expect(out).toMatch(/<button class="primary"[^>]*>Create a starter project and load it/);
    expect(out).not.toMatch(/<button[^>]*disabled[^>]*>/);
  });
  it('leads anyone else to checking a package', () => {
    const out = first(false);
    expect(out).toMatch(/<button class="primary"[^>]*>Check a package/);
    expect(out).not.toMatch(/<button[^>]*disabled[^>]*>/);
  });
});

describe('an update that adds nothing', () => {
  const check = { name: 'x', version: '1.0.1', previousVersion: '1.0.0', noPrevious: false, findings: [{ id: 'X1|a.js|1', rule: 'X1', severity: 'finding', file: 'a.js', line: 1, text: 'exec(x)', isNew: false, atInstall: false }], counts: { found: 1, newFound: 0, info: 0 }, verdict: { level: 'look', words: 'w' }, line: 'x 1.0.1: 1 thing found. 0 are new since 1.0.0.', notes: [] };
  it('says so above the lines that were there before', () => {
    const out = draw(Diff, { check, state: emptyState(), setError: none, refresh: none, setCheck: none, onCheck: none });
    expect(out).toContain('Nothing new since 1.0.0. Every line below was there before.');
  });
});

describe('the panel on a work item', () => {
  it('writes a place that is already in brackets once', () => {
    const out = draw(PanelView, { out: { request: { name: 'a', version: '1', state: 'checked' }, line: 'l', words: 'w', fresh: [{ rule: 'M1', file: '(registry record)', line: 0 }] }, onOpen: none });
    expect(out).toContain('(registry record)');
    expect(out).not.toContain('((');
  });
});
