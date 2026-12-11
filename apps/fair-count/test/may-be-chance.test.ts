// Behaviour held here: a teal cell that could be chance says so on the map, and the first page leads with the way in.
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HeatMap } from '../static/desk/src/App';

const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};

describe('the heat map', () => {
  const cols = Array.from({ length: 20 }, (_, i) => `kind ${i}`);
  const cell = (col: string, chi: number, state: string) => ({ row: '1.0', col, a: 8, b: 4, c: 12, d: 40, ratio: 2.4, range: [1.1, 5], chi, state, rowTotal: 20, otherTotal: 44 });
  const table = { rows: ['1.0'], cols, used: 100, leftOut: { noRow: 0, noCol: 0 }, counts: {} };
  const state = { settings: { source: 'sample', row: { kind: 'fixVersion' }, col: { kind: 'label' }, floor: 3 } };
  const map = (first: number) => draw(HeatMap, { table, cells: cols.map((c, i) => cell(c, i === 0 ? first : 0.2, i === 0 ? 'hot' : 'not_over')), state, onOpen: none, onCount: none });
  it('marks a teal cell that does not stand when all cells are allowed for', () => {
    expect(map(4.1)).toContain('hotcell chance');
    expect(map(4.1)).toContain('may be chance');
  });
  it('leaves a strong one unmarked', () => {
    expect(map(30)).not.toContain('hotcell chance');
  });
});

describe('the page outside a project', () => {
  it('puts the way in first', () => {
    const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
    const start = app.slice(app.indexOf('function Start()'), app.indexOf('function Owners('));
    expect(start).toContain('To see it now, make a starter project.');
    expect(start.indexOf('Create a starter project and load it')).toBeLessThan(start.indexOf('Open a project and pick Fair Count'));
  });
});
