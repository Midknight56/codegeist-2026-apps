// Behaviour held here: build guard and lines.
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Around, Approved, Diff } from '../static/desk/src/App';
import { emptyState } from '../static/desk/src/model';

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', '..', '..', ...p), 'utf8');
const app = read('apps', 'before-install', 'static', 'desk', 'src', 'App.tsx');
const css = read('apps', 'before-install', 'static', 'desk', 'src', 'styles.css');
const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};

describe('the lines around a finding are all seen', () => {
  it('draws each line as its own row, the marked one too', () => {
    const out = draw(Around, { lines: [{ n: 9, text: 'a' }, { n: 10, text: 'b' }], hit: 9 });
    expect(out).toContain('class="hit">   9  a</span>');
    expect(out).toContain('>  10  b</span>');
    expect(css).toMatch(/\.around span \{ display: block;/);
    expect(css).not.toContain('display: inline-block; width: 100%');
  });
});

describe('an approved version asks for no request', () => {
  it('hides the request line', () => {
    const check: any = { name: 'x', version: '1.0.0', fingerprint: 'f', findings: [], verdict: { level: 'none', words: 'w' }, line: 'l', notes: [] };
    const approval = { name: 'x', version: '1.0.0', fingerprint: 'f', state: 'approved', reasons: {}, approver: 'A', at: '2026-12-01' };
    const out = draw(Diff, { check, state: { ...emptyState(), approvals: [approval], canApprove: true }, setError: none, refresh: none, setCheck: none, onCheck: none });
    expect(out).not.toContain('Open a request for this version');
  });
});

describe('the approved list can guard a build', () => {
  it('offers the file and the script', () => {
    const approval = { name: 'x', version: '1.0.0', fingerprint: 'f', state: 'approved', reasons: {}, approver: 'A', at: '2026-12-01' };
    const out = draw(Approved, { state: { ...emptyState(), approvals: [approval] } });
    expect(out).toContain('Guard your build');
    expect(out).toContain('before-install.approved.json');
  });
});

describe('the screens', () => {
  it('read the projects again after making one', () => {
    const body = app.slice(app.indexOf('const loadSample'), app.indexOf('const removeSample'));
    expect(body).toContain('loadProjects()');
  });
  it('let the requests be searched', () => {
    expect(app).toContain('placeholder="Search the requests"');
  });
  it('style the file box and the ticks', () => {
    expect(css).toContain('::file-selector-button');
    expect(css).toContain('accent-color');
  });
});

describe('the words match the code', () => {
  const d = read('docs', 'submission', 'before-install', 'devpost.md');
  const g = read('apps', 'before-install', 'JUDGES.md');
  it('names the switch beside the administrator', () => {
    expect(d).toContain('administrators of the request project');
    expect(g).toContain('administrators of the request project');
  });
  it('names the sources', () => {
    expect(d).not.toContain('the United States cyber agency');
    expect(d).not.toContain("The package manager's own documentation");
  });
});
