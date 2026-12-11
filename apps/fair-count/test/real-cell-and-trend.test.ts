// A cell of a real public tracker opens like any cell, with its real counts, a trend over eight counts and the bugs on the
// tracker. A cell of your own tickets shows the trend from the counts the app kept.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { analyse, buildTable } from '@cg/engine-fair-count';
import { APACHE_HISTORY, PUBLIC_TABLES, sampleTickets } from '@cg/engine-fair-count/fixtures';
import { CellPage, Signals, Spark } from '../static/desk/src/App';
import { DEFAULT_SETTINGS } from '../static/desk/src/model';

const draw = (props: any) => renderToStaticMarkup(React.createElement(CellPage, props));
const none = () => {};
const state: any = { settings: { ...DEFAULT_SETTINGS, source: 'sample' }, book: {}, counted: null, ledger: null, sample: null, project: null };

describe('a cell of a public tracker', () => {
  const cells = analyse(PUBLIC_TABLES.KAFKA);
  const cell = cells.find((c) => c.row === '3.8.0' && c.col === 'system tests')!;
  const earlier = (APACHE_HISTORY.history.KAFKA['3.8.0|system tests'] ?? []).slice(0, -1).map((ratio, i) => ({ on: APACHE_HISTORY.dates[i], ratio }));
  const out = draw({ cell, cells, state, close: none, openItem: none, real: { project: 'KAFKA', earlier } });
  it('has real counts and a link to the bugs, and no work item to open', () => {
    expect(out).toContain('system tests in 3.8.0');
    expect(out).toContain('Read the 9 tickets behind this number on the public tracker.');
    expect(out).toContain('Open these 9 bugs on KAFKA');
    expect(out).toContain('issues.apache.org/jira/issues/?jql=');
    expect(out).not.toContain('Open a work item');
    expect(out).not.toContain('Who owns this');
  });
  it('shows the trend with its rule', () => {
    expect(out).toContain('Rising.');
    expect(out).toContain('Rising: the ratio went up at each of the last two counts and the cell is above its fair share now.');
    expect(out).toContain('<polyline');
  });
  it('says what chi squared is in plain words', () => {
    expect(out).toContain('how unlikely a gap this big is to be luck');
  });
});

describe('a cell of the starter data has no history to show', () => {
  const cells = analyse(buildTable(sampleTickets()));
  const cell = cells.find((c) => c.row === '5.2' && c.col === 'login loop')!;
  it('shows no trend line', () => {
    expect(draw({ cell, cells, state, close: none, openItem: none })).not.toContain('<polyline');
  });
});

describe('the cell page of the starter data', () => {
  const cells = analyse(buildTable(sampleTickets()));
  const cell = cells.find((c) => c.row === '5.2' && c.col === 'login loop')!;
  const out = draw({ cell, cells, state, close: none, openItem: none, writeSample: none, canWrite: true });
  it('has no line about a feature that is switched off, and the writing of the tickets is a setup step, not a button on the cell', () => {
    expect(out).not.toContain('opens once the tickets are in the project');
    expect(out).not.toContain('A link to them appears');
    expect(out).toContain('Open a work item for the owning team');
    expect(out).not.toContain('Write the 424 tickets');
  });
  it('keeps the counts and the formula behind "Show the working"', () => {
    expect(out).toContain('<summary>Show the working</summary>');
    expect(out.indexOf('Show the working')).toBeLessThan(out.indexOf('<table'));
    expect(out.indexOf('What to do next')).toBeLessThan(out.indexOf('Show the working'));
  });
});

describe('the inbox card of the starter data', () => {
  const cells = analyse(buildTable(sampleTickets()));
  const inbox = renderToStaticMarkup(React.createElement(Signals, { state, cells, update: none, openItem: none, onOpen: none, writeSample: none, canWrite: true } as any));
  it('names the setup step, not a line about a later step', () => {
    expect(inbox).not.toContain('opens once the tickets are in the project');
    expect(inbox).toContain('Open one work item');
    expect(inbox).not.toContain('Write the 424 tickets');
  });
});

describe('the starter view shows the work item a hot cell opens, before any ticket is written', () => {
  const cells = analyse(buildTable(sampleTickets()));
  const cell = cells.find((c) => c.row === '5.2' && c.col === 'login loop')!;
  const out = draw({ cell, cells, state, close: none, openItem: none });
  it('has the one button that opens it, and says what it will say', () => {
    expect(out).toContain('It will say:');
    expect(out).toContain('Look at login loop in 5.2: 4.1 times its share. Above its fair share.');
    expect(out).toContain('19 of 64');
    expect(out).toContain('Open a work item for the owning team');
  });
  it('shows it for a cell that is over its share only', () => {
    const calm = cells.find((c) => c.state !== 'hot' && c.state !== 'only_here')!;
    expect(draw({ cell: calm, cells, state, close: none, openItem: none })).not.toContain('It will say:');
  });
});

describe('the trend line has labelled axes and values', () => {
  const svg = renderToStaticMarkup(React.createElement(Spark, { points: [3.9, 4.5, 5, 7.4] }));
  it('names what the two axes are and where the line sits at the same share', () => {
    expect(svg).toContain('>ratio<');
    expect(svg).toContain('>oldest count<');
    expect(svg).toContain('>now<');
    expect(svg).toContain('>1× is the same share as elsewhere<');
  });
  it('prints the value at each count', () => {
    for (const v of ['3.9', '4.5', '5.0', '7.4']) expect(svg).toContain(`>${v}<`);
  });
});
