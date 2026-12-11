// Every public case was followed to the next patch where it could be, the results that go against the share included, and
// the cell page opens with what to do.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { analyse, buildTable } from '@cg/engine-fair-count';
import { FOLLOW_UPS, sampleTickets } from '@cg/engine-fair-count/fixtures';
import { CellPage } from '../static/desk/src/App';
import { PublicAll, publicCases } from '../static/desk/src/example';
import { DEFAULT_SETTINGS } from '../static/desk/src/model';

const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};

describe('the follow up of the public cases', () => {
  it('covers each case once, and its tally adds up', () => {
    expect(FOLLOW_UPS.rows.map((r) => `${r.project} ${r.component}`).sort()).toEqual(publicCases().map((c) => `${c.project} ${c.col}`).sort());
    const t = (v: string) => FOLLOW_UPS.rows.filter((r) => r.verdict === v).length;
    expect([t('share'), t('count'), t('the same'), t('cannot be followed')]).toEqual([FOLLOW_UPS.towardShare, FOLLOW_UPS.towardCount, FOLLOW_UPS.same, FOLLOW_UPS.cases - FOLLOW_UPS.followed]);
    expect(FOLLOW_UPS).toMatchObject({ cases: 33, followed: 24, towardShare: 10, towardCount: 8, same: 6 });
  });
  it('is on the screen, both ways', () => {
    const out = draw(PublicAll, {});
    expect(out).toContain('Next patch fixed');
    expect(out).toContain('24 of the 33 could be followed');
    expect(out).toContain('10 the next patch fixed a larger part of the bugs of the release the share named, in 8 of the one the count named, and 6 tied');
    expect(out).toContain('no more than luck would give');
    expect(out).not.toContain('Added together');
  });
});

describe('the cell page of a release above its fair share', () => {
  const table = buildTable(sampleTickets());
  const cells = analyse(table);
  const hot = cells.find((c) => c.row === '5.2' && c.col === 'login loop')!;
  const state: any = { settings: { ...DEFAULT_SETTINGS, source: 'sample' }, book: {}, counted: null, ledger: null, sample: null, project: null };
  const out = draw(CellPage, { cell: hot, cells, state, close: none, openItem: none });
  it('says what to do before the numbers', () => {
    expect(out).toContain('Read the 19 tickets behind this number, then give one work item to the team that owns them.');
    expect(out.indexOf('What to do next')).toBeLessThan(out.indexOf('<table'));
  });
});
