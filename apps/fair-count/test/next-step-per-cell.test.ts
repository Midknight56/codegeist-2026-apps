// "What to do next" says something about this cell, taken from the counts of every cell: how big the kind is inside the
// release, what else is big there, and whether other releases stand out for the same kind.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { analyse, buildTable } from '@cg/engine-fair-count';
import { PUBLIC_TABLES, sampleTickets } from '@cg/engine-fair-count/fixtures';
import { CellPage } from '../static/desk/src/App';
import { DEFAULT_SETTINGS, nextStepLines } from '../static/desk/src/model';

const cells = analyse(buildTable(sampleTickets()));
const hot = cells.find((c) => c.row === '5.2' && c.col === 'login loop')!;
const state: any = { settings: { ...DEFAULT_SETTINGS, source: 'sample' }, book: {}, counted: null, ledger: null, sample: null, project: null };
const none = () => {};

describe('the next step of a cell', () => {
  it('says how big the kind is inside the release, from the counts', () => {
    const lines = nextStepLines(hot, cells);
    expect(lines[0]).toContain('login loop is 30% of the tickets in 5.2 (19 of 64)');
  });
  it('names the next biggest kind of that release, with its own count', () => {
    const second = cells.filter((c) => c.row === '5.2' && c.col !== 'login loop').sort((x, y) => y.a - x.a)[0];
    expect(nextStepLines(hot, cells)[0]).toContain(`the next biggest kind there is ${second.col}, ${second.a} tickets`);
  });
  it('says when no other release stands out for the same kind', () => {
    expect(nextStepLines(hot, cells).join(' ')).toContain('stands out in no other release');
  });
  it('lists the other releases that do stand out, when there are some', () => {
    const t = PUBLIC_TABLES.KAFKA;
    const kc = analyse(t);
    const withOthers = kc.filter((c) => (c.state === 'hot' || c.state === 'only_here') && kc.some((o) => o.col === c.col && o.row !== c.row && (o.state === 'hot' || o.state === 'only_here')))[0];
    if (withOthers) expect(nextStepLines(withOthers, kc).join(' ')).toContain('also stands out in');
  });
  it('is on the cell page, instead of one sentence for every cell', () => {
    const out = renderToStaticMarkup(React.createElement(CellPage, { cell: hot, cells, state, close: none, openItem: none, writeSample: none, canWrite: true }));
    expect(out).toContain('login loop is 30% of the tickets in 5.2');
  });
});
