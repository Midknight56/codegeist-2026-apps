// Behaviour held here: a finding is named in plain words, and the grey words can be read.
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PanelView, ruleLabel } from '../static/desk/src/App';

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', ...p), 'utf8');
const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));

describe('a finding has a name, not only a code', () => {
  it('says what was found', () => {
    expect(ruleLabel('I1')).toBe('A script runs at install');
    expect(ruleLabel('E1')).toBe('Reads the whole environment');
  });
  it('on the work item panel too', () => {
    const out = draw(PanelView, { out: { request: { name: 'x', version: '1', state: 'checked' }, line: 'x', fresh: [{ rule: 'I1', file: 'package.json', line: 4 }] }, onOpen: () => {} });
    expect(out).toContain('A script runs at install (package.json:4)');
  });
  it('and on the rows and the reason boxes of the check', () => {
    expect(read('App.tsx')).not.toContain('<span className="rule">{f.rule}</span>');
  });
});

describe('grey words can be read', () => {
  const css = read('styles.css');
  const lum = (hex: string) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const root = css.slice(css.indexOf(':root'), css.indexOf('}', css.indexOf(':root')));
  const v = (name: string) => new RegExp(`--${name}: (#[0-9a-f]{6})`).exec(root)![1];
  it('at 7 to 1 or better on the dark page, in text of 15 px', () => {
    expect(ratio(v('muted'), v('panel2'))).toBeGreaterThan(7);
    expect(css).not.toContain('#8f8676');
    expect(css).toContain('font: 15px/1.5 var(--mono)');
  });
});

describe('the first screen shows what a result looks like', () => {
  it('with a worked example, held to the engine by worked-card.test.ts', () => {
    expect(read('App.tsx')).toContain('className="worked"');
  });
});
