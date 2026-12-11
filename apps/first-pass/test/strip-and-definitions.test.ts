// The first screen says what the stamp and the release desk are, and the desk shows a strip of four counts beside the stamp.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FirstRun } from '../static/desk/src/App';
import { summaryStrip } from '../static/desk/src/model';
import fs from 'node:fs';
import path from 'node:path';

const desk = fs.readFileSync(path.join(__dirname, '../static/desk/src/App.tsx'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../static/desk/src/styles.css'), 'utf8');

describe('the first screen', () => {
  const out = renderToStaticMarkup(React.createElement(FirstRun as any, { canAdmin: true, onSample: () => {}, onOwn: () => {}, busy: false, presentation: false }));
  it('says what the release desk and the stamp are', () => {
    expect(out).toContain('The release desk is the main screen');
    expect(out).toContain('The stamp is its one answer');
    expect(out).toContain('Do not send');
  });
});

describe('the strip beside the stamp', () => {
  it('counts blockers, warnings, stale answers and past rejections, in that order', () => {
    expect(summaryStrip({ blockers: 3, warnings: 2, stale: 2, rejections: 1 })).toEqual(['3 blockers', '2 warnings', '2 stale answers', '1 past rejection']);
  });
  it('says one and none in words', () => {
    expect(summaryStrip({ blockers: 1, warnings: 0, stale: 1, rejections: 0 })).toEqual(['1 blocker', 'no warnings', '1 stale answer', 'no past rejections']);
  });
  it('is drawn in the row of the stamp', () => {
    const row = desk.slice(desk.indexOf('className="stamprow"'), desk.indexOf('className="stamprow"') + 900);
    expect(row).toContain('className="strip"');
  });
});

describe('the blocker titles', () => {
  it('are at least 19 pixels', () => {
    const m = css.match(/\.finding\.must \.fh strong \{[^}]*font-size: (\d+)px/);
    expect(Number(m?.[1])).toBeGreaterThanOrEqual(19);
  });
});
