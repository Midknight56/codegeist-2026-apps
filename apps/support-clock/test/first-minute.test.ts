// Behaviour held here: the first minute on an empty site.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { evaluate, DEFAULT_SETTINGS } from '@cg/engine-support-clock';
import { FirstRun, Board, LANE_SHOWS } from '../static/desk/src/App';

const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};

describe('the first screen', () => {
  const first = (projects: { key: string; name: string }[]) => draw(FirstRun, { projects, busy: false, presentation: false, onSample: none, onOwn: none });
  it('says that one of their own projects can take the starter data', () => {
    expect(first([{ key: 'ITO', name: 'IT Operations' }])).toContain('Or choose one of your projects below to load the starter data into it.');
  });
  it('says nothing about choosing when there is no project to choose', () => {
    expect(first([])).not.toContain('choose one of your projects');
  });
});

describe('the board fits a screen', () => {
  const product = { name: 'nodejs', label: 'Node.js', releases: [{ name: '20', label: '20', eolFrom: '2026-04-30', isEol: true }] } as any;
  const components = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, name: `service ${i}`, product: 'nodejs', version: '20', matters: 'normal' as const }));
  const items = components.map((c) => evaluate(c, product, '2026-12-15', DEFAULT_SETTINGS));
  const out = draw(Board, { state: { components, settings: DEFAULT_SETTINGS, workItems: {}, doneItems: [] }, items, asOf: '2026-12-15', look: none, open: none, loading: false, products: {}, refresh: none });
  it('shows the first few cards of a column and says how many more there are', () => {
    expect(LANE_SHOWS).toBe(5);
    expect(out.split('class="card-mini').length - 1).toBe(5);
    expect(out).toContain('Show all 12');
  });
  it('offers no button that would open nothing', () => {
    const done = Object.fromEntries(components.map((c) => [c.id, 'X-1']));
    const quiet = draw(Board, { state: { components, settings: DEFAULT_SETTINGS, workItems: done, doneItems: [] }, items, asOf: '2026-12-15', look: none, open: none, loading: false, products: {}, refresh: none });
    expect(quiet).not.toContain('Open 0 upgrade');
  });
});
