// A stricter rule a team may choose, a narrower grid, and sorting into components.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { analyse, buildTable, EVANS_2001, judge, rulesFor, type Ticket } from '@cg/engine-fair-count';
import * as A from '../server/rovo';
import { HeatMap } from '../static/desk/src/App';
import { DEFAULT_SETTINGS, overOnly } from '../static/desk/src/model';

const tk = (rows: string[], cols: string[], n: number): Ticket[] => Array.from({ length: n }, (_, i) => ({ key: `X-${rows[0]}-${cols[0]}-${i}`, rows, cols }));
const table = buildTable([...tk(['5.2'], ['loop'], 19), ...tk(['5.2'], ['x'], 45), ...tk(['5.1'], ['loop'], 20), ...tk(['5.1'], ['x'], 280)]);
const cells = analyse(table);
const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};

describe('the stricter rule', () => {
  // few tickets, a high ratio, and a range that still reaches below 1
  const thin = { a: 3, b: 3, c: 20, d: 120 };
  it('is off unless a team chooses it', () => {
    expect(rulesFor({ floor: 3 })).toEqual(EVANS_2001);
    expect(rulesFor({ floor: 5, strict: true })).toMatchObject({ floor: 5, minLow: 1 });
  });
  it('does not call a cell over while its range reaches 1', () => {
    const loose = judge(thin, { ...EVANS_2001, minChi: 0 });
    expect(loose.state).toBe('hot');
    expect(loose.range!.low).toBeLessThan(1.5);
    expect(judge(thin, { ...EVANS_2001, minChi: 0, minLow: 1.5 }).state).toBe('not_over');
  });
});

describe('the grid can be narrowed to what is over', () => {
  it('keeps only the rows and kinds with a cell above its fair share', () => {
    expect(overOnly(table.rows, table.cols, cells)).toEqual({ rows: ['5.2'], cols: ['loop'] });
    const state = { settings: { ...DEFAULT_SETTINGS, source: 'jira', started: true }, book: {}, counted: null };
    expect(draw(HeatMap, { table, cells, state, onOpen: none, onCount: none })).toContain('Only what is above its fair share');
  });
});

describe('sorting into a component', () => {
  const counted = { table: buildTable([...tk(['5.2'], ['Sign in'], 5), ...tk(['5.1'], ['Pay'], 5)]), countedAt: 'x', floor: 3, kindPrefix: null, rowField: 'fixVersion', row: { kind: 'fixVersion' as const }, col: { kind: 'component' as const } };
  const deps = (have: string[], writes: string[]) => ({ canSee: async () => true, canEdit: async () => true, counted: async () => counted, componentsOf: async () => have, addComponent: async (k: string, n: string) => { writes.push(`${k} ${n}`); } }) as never;
  it('adds a component that the count knows, to a work item with none', async () => {
    const writes: string[] = [];
    expect(await A.proposeKind(deps([], writes), { projectKey: 'PX', issueKey: 'PX-3', kind: 'sign in' })).toContain('Saved.');
    expect(writes).toEqual(['PX-3 Sign in']);
  });
  it('leaves one that has a component, and refuses an unknown one', async () => {
    const writes: string[] = [];
    expect(await A.proposeKind(deps(['Pay'], writes), { projectKey: 'PX', issueKey: 'PX-3', kind: 'Sign in' })).toContain('Not saved.');
    expect(await A.proposeKind(deps([], writes), { projectKey: 'PX', issueKey: 'PX-3', kind: 'Nothing' })).toContain('Not saved.');
    expect(writes).toEqual([]);
  });
});
