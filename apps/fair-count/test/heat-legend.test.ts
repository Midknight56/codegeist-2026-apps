// The heat map says what its colours mean, above the grid, in words big enough to read in a gallery picture.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { analyse, buildTable } from '@cg/engine-fair-count';
import { sampleTickets } from '@cg/engine-fair-count/fixtures';
import { HeatMap } from '../static/desk/src/App';
import { DEFAULT_SETTINGS } from '../static/desk/src/model';
import fs from 'node:fs';
import path from 'node:path';

const table = buildTable(sampleTickets());
const cells = analyse(table);
const state: any = { settings: { ...DEFAULT_SETTINGS, source: 'sample' }, book: {}, counted: null };
const out = renderToStaticMarkup(React.createElement(HeatMap, { table, cells, state, onOpen: () => {}, onCount: () => {} }));
const css = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'styles.css'), 'utf8');

describe('the heat map legend', () => {
  it('has three swatches with their words, before the grid', () => {
    expect(out).toContain('class="legend"');
    for (const words of ['Above its fair share', 'Too few to tell', 'Not above its fair share']) expect(out).toContain(words);
    expect(out.indexOf('class="legend"')).toBeLessThan(out.indexOf('<table class="heat"'));
  });
  it('shows the ratio and the labels at 18 pixels or more', () => {
    const size = (selector: string) => Number((css.match(new RegExp(`${selector.replace(/[.[\\]]/g, '\\$&')} [^}]*?font(?:-size)?: (?:\\d+ )?(\\d+)px`)) ?? [])[1]);
    expect(size('.heat td .ratio')).toBeGreaterThanOrEqual(18);
    expect(size('.heat td .n')).toBeGreaterThanOrEqual(14);
  });
});

describe('the heat map says it in plain words, and keeps the statistics for the working', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
  const heat = src.slice(src.indexOf('Each cell:'), src.indexOf('</p>', src.indexOf('Each cell:')));
  it('names no statistician and no formula under the heat map', () => {
    expect(heat).not.toMatch(/\b(Benjamini|Hochberg|chi|Yates|ratio)\b/i);
    expect(heat).toContain('how many times as common it is here as in the other');
  });
});
