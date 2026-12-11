// Behaviour held here: a date from the public list shows where it came from; the work item panel says who and what was
// decided; an entry with no date says what to do.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { evaluate, DEFAULT_SETTINGS } from '@cg/engine-support-clock';
import { Board, Candidates, PanelView, SampleAgain } from '../static/desk/src/App';

const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};
const product = { name: 'postgresql', label: 'PostgreSQL', releases: [{ name: '16', label: '16', eolFrom: '2028-11-09', isEol: false }] } as any;
const c = (extra: object = {}) => ({ id: 'a', name: 'orders database', product: 'postgresql', version: '16', matters: 'high' as const, owner: 'Data team', where: 'production', ...extra });

describe('adding something shows where its date comes from', () => {
  it('names the public list and the day it was read', () => {
    const cand = { key: '1', name: 'PostgreSQL 16', productSlug: 'postgresql', release: '16', proposal: { version: '16', where: 'typed' }, info: { product, url: 'https://endoflife.date/postgresql', readAt: '2026-12-08T10:00:00Z', from: 'live' } };
    const out = draw(Candidates, { list: [cand], index: [], asOf: '2026-12-15', onPick: none, onRelease: none, onName: none, onEdit: none, onAccept: none, onSkip: none });
    expect(out).toContain('https://endoflife.date/postgresql');
    expect(out).toContain('read 8 Dec 2026');
  });
});

describe('the panel on a work item', () => {
  const panel = (extra: object) => draw(PanelView, { item: evaluate(c(extra), product, '2026-12-15', DEFAULT_SETTINGS), onOpen: none });
  it('says the owner, where it runs, the days left and that nothing was decided', () => {
    const out = panel({});
    for (const t of ['Data team', 'production', 'Time left', 'No decision yet']) expect(out, t).toContain(t);
  });
  it('says who signed and until when', () => {
    const out = panel({ decision: { kind: 'exception', reason: 'waiting', approver: 'Dana', decidedAt: '2026-12-01', until: '2027-01-10' } });
    expect(out).toContain('Signed by Dana until 10 Jan 2027: waiting');
  });
});

describe('an entry with no published date', () => {
  it('says what can be done', () => {
    const items = [evaluate(c({ version: '99' }), undefined, '2026-12-15', DEFAULT_SETTINGS)];
    const out = draw(Board, { state: { components: [c()], settings: DEFAULT_SETTINGS, workItems: {}, doneItems: [] }, items, asOf: '2026-12-15', look: none, open: none, loading: false, products: {}, refresh: none });
    expect(out).toContain('Open one to type the date you were told, with its address.');
  });
});

describe('Settings when the remembered project is gone', () => {
  const out = (chosen: string, extra: object = {}) => draw(SampleAgain, { projects: [{ key: 'ITO', name: 'IT' }], chosen, busy: false, isAdmin: true, onSample: none, ...extra });
  const button = (html: string) => /<button[^>]*>Load the starter data<\/button>/.exec(html)![0];
  it('does not load into it, and says what to do', () => {
    expect(button(out('SCDEMO'))).toContain('disabled');
    expect(out('SCDEMO')).toContain('Choose a project above, or create a starter project.');
    expect(button(out('ITO'))).not.toContain('disabled');
  });
  it('shows why a load failed beside the button', () => {
    expect(out('ITO', { problem: 'The project ITO is not there any more.' })).toContain('The project ITO is not there any more.');
  });
});
