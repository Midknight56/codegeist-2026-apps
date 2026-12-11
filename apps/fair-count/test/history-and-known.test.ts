// Behaviour held here: history and known.
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { analyse, buildTable, cellKey, restore, type Ticket } from '@cg/engine-fair-count';
import { CellPage, HeatMap, Method, Signals, Unsorted, GadgetView, PanelView } from '../static/desk/src/App';
import { DEFAULT_SETTINGS, earlierOf } from '../static/desk/src/model';
import { projectPageUrl } from '../static/desk/src/open';

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', '..', '..', ...p), 'utf8');
const tk = (rows: string[], cols: string[], n: number): Ticket[] => Array.from({ length: n }, (_, i) => ({ key: `X-${rows[0]}-${cols[0]}-${i}`, rows, cols }));
const table = buildTable([...tk(['5.2'], ['loop'], 19), ...tk(['5.2'], ['x'], 45), ...tk(['5.1'], ['loop'], 20), ...tk(['5.1'], ['x'], 280)]);
const cells = analyse(table);
const hot = cells.find((c) => c.row === '5.2' && c.col === 'loop')!;
const state = (patch: any = {}, settings: any = {}) => ({ settings: { ...DEFAULT_SETTINGS, source: 'jira', started: true, ...settings }, book: {}, counted: { table, countedAt: '2026-12-08T10:00:00.000Z', read: 364, unsorted: ['P-9'], history: [{ countedAt: '2026-12-01T10:00:00.000Z', ratios: { [cellKey('5.2', 'loop')]: 2.1 } }] }, ledger: null, sample: null, project: { key: 'P', id: '1' }, canAdmin: true, ...patch });
const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};

describe('how a cell moved', () => {
  it('lists the ratios of earlier counts', () => {
    expect(earlierOf(state().counted as any, hot)).toEqual([{ on: '2026-12-01', ratio: 2.1 }]);
    const out = draw(CellPage, { cell: hot, cells, state: state(), close: none, openItem: none });
    expect(out).toContain('2.1× on 2026-12-01');
  });
});

describe('the sizes of the releases are on the screen', () => {
  it('beside each row of the heat map', () => {
    expect(draw(HeatMap, { table, cells, state: state(), onOpen: none, onCount: none })).toMatch(/<th>5\.2<small[^>]*>64 tickets<\/small>/);
  });
});

describe('a known result keeps its words and can come back', () => {
  const book = { [cellKey(hot.row, hot.col)]: { state: 'dismissed', since: '2026-12-01', dismissedReason: 'expected' } };
  it('shows the verdict and a way back', () => {
    const out = draw(Signals, { state: state({ book }), cells, update: none, openItem: none, onOpen: none });
    expect(out).toContain('times its share');
    expect(out).toContain('Bring it back');
  });
  it('is known again after that', () => {
    expect(restore(book as any, cellKey(hot.row, hot.col), '2026-12-08')[cellKey(hot.row, hot.col)]).toEqual({ state: 'known', since: '2026-12-08' });
  });
});

describe('only what works is offered', () => {
  const words = { row: { one: 'release', many: 'releases' }, col: { one: 'priority', many: 'priorities' } };
  it('asks the agent to sort only when the columns are labels', () => {
    const t = { ...table, leftOut: { noRow: 0, noCol: 1 } };
    expect(draw(Unsorted, { state: state({}, { col: { kind: 'priority' } }), table: t, words })).not.toContain('ask the Fair Count agent'); // components can be written too, priorities cannot
    expect(draw(Unsorted, { state: state(), table: t, words })).toContain('ask the Fair Count agent');
  });
});

describe('the caveat of the method is said', () => {
  it('on the method page and in the write up', () => {
    expect(draw(Method, { cell: hot, rules: { floor: 3, minRatio: 2, minChi: 4 }, words: { row: { one: 'release', many: 'releases' }, col: { one: 'kind', many: 'kinds' } } })).toContain('worse at everything');
    expect(read('docs', 'submission', 'fair-count', 'devpost.md')).toContain('worse at everything');
  });
});

describe('panel and gadget', () => {
  it('say when the count is old, and the panel leads into the app', () => {
    const panel = draw(PanelView, { out: { cells: [hot], words: { row: { many: 'releases' } }, floor: 3, countedAt: '2020-01-01T00:00:00.000Z' }, onOpen: none });
    expect(panel).toContain('more than a day old');
    expect(panel).toContain('Open Fair Count');
    expect(draw(GadgetView, { out: { key: 'P', cells: [hot], countedAt: '2020-01-01T00:00:00.000Z', reason: null }, onOpen: none })).toContain('more than a day old');
  });
});

describe('the address fits the kind of project', () => {
  const id = 'ari:cloud:ecosystem::extension/a9e2dd8b-05b7-47e1-a3cd-0fc3425ce74a/b2553f9a-fda0-4a95-b65a-e4cb40099864/static/x';
  it('uses the business and service paths', () => {
    expect(projectPageUrl(id, 'ABC', 'business')).toContain('/jira/core/projects/ABC/');
    expect(projectPageUrl(id, 'ABC', 'service_desk')).toContain('/jira/servicedesk/projects/ABC/');
    expect(projectPageUrl(id, 'ABC')).toContain('/jira/software/projects/ABC/');
  });
});

describe('the words match the code', () => {
  it('does not promise isolation by work item security', () => {
    expect(read('docs', 'submission', 'fair-count', 'devpost.md')).not.toContain("that person's count is shown to them only");
  });
});
