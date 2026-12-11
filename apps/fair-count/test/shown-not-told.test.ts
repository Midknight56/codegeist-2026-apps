// What the page claims is on a screen: the sentence cannot be misread, the panel and gadget draw the two shares, every
// public case is listed with its source, a wrong note is refused in front of you, and no button is shown that cannot be pressed.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { analyse, blameSentence, buildTable, checkNote } from '@cg/engine-fair-count';
import { PUBLIC_TABLES, sampleTickets } from '@cg/engine-fair-count/fixtures';
import { GadgetView, NoteCheck, PanelView, noteAnswer } from '../static/desk/src/App';
import { PublicAll, publicCases } from '../static/desk/src/example';

const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};
const table = buildTable(sampleTickets());
const hot = analyse(table).find((c) => c.row === '5.2' && c.col === 'login loop')!;
const words = { row: { one: 'release', many: 'releases' }, col: { one: 'kind', many: 'kinds' } };

describe('the first sentence', () => {
  it('cannot be read as the size of a release', () => {
    expect(blameSentence(table, 'login loop')).toBe('The count blames 5.1: 20 of the 45 login loop tickets are in it. The share blames 5.2: 19 of its 64 tickets, 4.1 times its share.');
  });
});

describe('the panel and the gadget draw the two shares', () => {
  it('on a work item', () => {
    const out = draw(PanelView, { out: { cells: [hot], words, floor: 3, countedAt: new Date().toISOString(), reason: null }, onOpen: none });
    expect(out).toContain('class="shares"');
    expect(out).toContain('19 of 64');
    expect(out).toContain('26 of 360');
  });
  it('on a dashboard', () => {
    const out = draw(GadgetView, { out: { key: 'FC', cells: [hot], countedAt: null, reason: null }, onOpen: none });
    expect(out).toContain('class="shares"');
    expect(out).toContain('26 of 360');
  });
});

describe('the public cases', () => {
  it('are the 33 the page speaks of', () => {
    expect(publicCases()).toHaveLength(33);
  });
  it('lists the first six, all 33 one click away, each tracker with the search that gives its bugs', () => {
    const out = draw(PublicAll, {});
    expect(out.split('<tr').length - 2).toBe(6);
    expect(out).toContain('Show all 33');
    for (const p of ['KAFKA', 'SPARK', 'FLINK']) expect(out).toContain(`https://issues.apache.org/jira/issues/?jql=project%20%3D%20${p}`);
    expect(Object.keys(PUBLIC_TABLES)).toHaveLength(5);
  });
});

describe('a note, checked where you can see it', () => {
  it('refuses a number that is not the cell\'s, and says the cell\'s own', () => {
    const r = noteAnswer(hot, '5.2 has 5 times the login loops', table.rows);
    expect(r.ok).toBe(false);
    expect(r.text).toContain('19 of 64 here, 26 of 360 elsewhere, ratio 4.1');
    expect(r).toMatchObject({ ok: checkNote(hot, '5.2 has 5 times the login loops', table.rows.filter((x) => x !== hot.row)).ok });
  });
  it('accepts a note with the cell\'s numbers', () => {
    expect(noteAnswer(hot, '5.2 has 4.1 times its share of login loops: 19 of 64', table.rows).ok).toBe(true);
  });
  it('is offered on the cell page', () => {
    expect(draw(NoteCheck, { cell: hot, rows: table.rows })).toContain('Check a note');
  });
});
