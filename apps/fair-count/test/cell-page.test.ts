// Behaviour held here: cell page.
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { analyse, buildTable, cellKey, checkNote, type Ticket } from '@cg/engine-fair-count';
import * as A from '../server/rovo';
import { CellPage, GadgetSetup, GadgetView, HeatMap, Method, Signals, SettingsView, Unsorted } from '../static/desk/src/App';
import { DEFAULT_SETTINGS } from '../static/desk/src/model';

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', '..', '..', ...p), 'utf8');
const tk = (rows: string[], cols: string[], n: number): Ticket[] => Array.from({ length: n }, (_, i) => ({ key: `X-${rows[0]}-${cols[0]}-${i}`, rows, cols }));
const table = buildTable([...tk(['5.2'], ['loop'], 19), ...tk(['5.2'], ['x'], 45), ...tk(['5.1'], ['loop'], 20), ...tk(['5.1'], ['x'], 280)]);
const cells = analyse(table);
const hot = cells.find((c) => c.row === '5.2' && c.col === 'loop')!;
const cold = cells.find((c) => c.row === '5.1' && c.col === 'loop')!;
const state = (patch: any = {}, settings: any = {}) => ({ settings: { ...DEFAULT_SETTINGS, source: 'jira', started: true, ...settings }, book: {}, counted: { table, countedAt: '2026-12-01T10:00:00.000Z', read: 364, unsorted: [] }, ledger: null, sample: null, project: { key: 'P', id: '1' }, canAdmin: true, ...patch });
const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};

describe('a release name is not a free number', () => {
  const names = ['5.0', '5.1'];
  it('refuses a ratio that only matches the name of another release', () => {
    for (const t of ['Ratio is 5.1 times its share.', 'loop is 5.1x in 5.2.', 'The ratio is 5.1.', 'In 5.2 it is 5.1% more.']) expect(checkNote(hot, t, names), t).toMatchObject({ ok: false });
  });
  it('still reads the name where it is a name', () => {
    for (const t of ['19 of 64 tickets in 5.2 are loop, more than in 5.1.', '5.2 has 19 loop tickets. 5.1 has 20.', 'Release 5.2 is above its fair share.']) expect(checkNote(hot, t, names), t).toEqual({ ok: true });
  });
});

describe('the cell page offers only what can be done there', () => {
  const page = (cell: any, st: any) => draw(CellPage, { cell, cells, state: st, close: none, openItem: none });
  it('says nothing about work items or notes on a cell that is not over', () => {
    const out = page(cold, state({}, { source: 'sample' }));
    expect(out).not.toContain('once the tickets are in the project');
    expect(out).not.toContain('ask the Fair Count agent');
  });
  it('asks for a note only when the cell has a work item', () => {
    expect(page(hot, state())).not.toContain('ask the Fair Count agent');
    expect(page(hot, state({ book: { [cellKey(hot.row, hot.col)]: { state: 'known', since: '2026-12-01', workItem: 'P-1' } } }))).toContain('ask the Fair Count agent');
  });
});

describe('dismissing needs a reason before the button can be pressed', () => {
  it('draws Dismiss disabled while the reason is empty', () => {
    const book = Object.fromEntries(cells.filter((c) => c.state === 'hot').map((c) => [cellKey(c.row, c.col), { state: 'known', since: '2026-12-01' }]));
    const out = draw(Signals, { state: state({ book }), cells, update: none, openItem: none, onOpen: none });
    expect(out).toMatch(/<button disabled=""[^>]*>Dismiss</);
  });
  it('dates "nothing new" by the last count, not by today', () => {
    const calm = analyse(buildTable([...tk(['1'], ['a'], 10), ...tk(['2'], ['a'], 10), ...tk(['1'], ['b'], 10), ...tk(['2'], ['b'], 10)]));
    expect(draw(Signals, { state: state(), cells: calm, update: none, openItem: none, onOpen: none })).toContain('2026-12-01');
  });
});

describe('a person who may not edit is told why there are no keys', () => {
  it('shows a plain line instead of dots', () => {
    const left = { ...table, leftOut: { noRow: 0, noCol: 4 } };
    const out = draw(Unsorted, { state: state(), table: left, words: { row: { one: 'release', many: 'releases' }, col: { one: 'kind of problem', many: 'kinds of problem' } } });
    expect(out).toContain('may edit work items');
    expect(out).not.toContain('...');
    expect(out).not.toContain('this ticket');
  });
});

describe('the words follow the fields everywhere', () => {
  const words = { row: { one: 'component', many: 'components' }, col: { one: 'priority', many: 'priorities' } };
  it('on the heat map and the method page', () => {
    const st = state({}, { row: { kind: 'component' }, col: { kind: 'priority' } });
    for (const out of [draw(HeatMap, { table, cells, state: st, onOpen: none, onCount: none }), draw(Method, { cell: hot, rules: { floor: 3, minRatio: 2, minChi: 4 }, words })]) expect(out).not.toMatch(/\breleases?\b/);
  });
  it('in what the agent is told', async () => {
    const counted = { table, countedAt: '2026-12-01', floor: 3, kindPrefix: null, rowField: 'component', row: { kind: 'component' as const }, col: { kind: 'priority' as const } };
    const out = await A.getShare({ canSee: async () => true, counted: async () => counted } as never, { projectKey: 'PX', release: '5.2', kind: 'loop' });
    expect(out).toContain('other components');
  });
});

describe('only an administrator is offered the sample buttons', () => {
  it('disables removing for others', () => {
    const out = draw(SettingsView, { state: state({ canAdmin: false, ledger: { items: [] } }), update: async () => true, onRemove: none, onForget: none, problem: null, busy: false, onCount: none });
    expect(out).toMatch(/<button disabled=""[^>]*>Remove the starter data</);
    expect(out).toContain('size="36"');
  });
});

describe('the pages say what is built', () => {
  it('no longer lists the work item panel as next', () => {
    const devpost = read('docs', 'submission', 'fair-count', 'devpost.md');
    expect(devpost.slice(devpost.indexOf('## What is next'))).not.toMatch(/panel/i);
  });
  it('lets a judge use any project, and opens a work item before the note', () => {
    const judges = read('apps', 'fair-count', 'JUDGES.md');
    expect(judges).toContain('your project key');
    expect(judges).toContain('Open a work item for the owning team');
    expect(judges).not.toContain('then "Count again"');
  });
});

describe('the gadget on a dashboard', () => {
  it('is in the manifest with its settings view', () => {
    const m = read('apps', 'fair-count', 'manifest.yml');
    expect(m).toContain('jira:dashboardGadget:');
    expect(m).toMatch(/edit:\s+resource: desk/);
  });
  it('draws the cells, the date and a way into the app', () => {
    const out = draw(GadgetView, { out: { key: 'ABC', cells: [hot], more: 2, countedAt: '2026-12-01T10:00:00.000Z', reason: null }, onOpen: none });
    expect(out).toContain('loop in 5.2');
    expect(out).toContain('2026-12-01');
    expect(out).toContain('and 2 more');
    expect(out).toContain('Open Fair Count');
  });
  it('lets the person pick a project', () => {
    const out = draw(GadgetSetup, { projects: [{ key: 'ABC', name: 'Phone app' }], chosen: '', onSave: none });
    expect(out).toContain('Phone app (ABC)');
    expect(out).toMatch(/<button[^>]*disabled=""[^>]*>Save</);
  });
});

describe('a question about the wrong release is answered with the right one (seen live in chat)', () => {
  const counted = { table, countedAt: '2026-12-01', floor: 3, kindPrefix: 'kind-', rowField: 'fixVersion' };
  const ask = (release: string) => A.getShare({ canSee: async () => true, counted: async () => counted } as never, { projectKey: 'PX', release, kind: 'loop' });
  it('says which release is over, in the same line', async () => {
    const out = await ask('5.1');
    expect(out).toContain('Not over.');
    expect(out).toContain('Above its fair share instead: 5.2 (19 of 64, 4.5 times its share).');
  });
  it('adds nothing when the release asked about is the one over', async () => {
    expect(await ask('5.2')).not.toContain('instead');
  });
});
