// The first screen has one button that stands out and none that looks broken; the board does not fill with calm rings.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { evaluate, DEFAULT_SETTINGS } from '@cg/engine-support-clock';
import { FirstRun, Board } from '../static/desk/src/App';

const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};

describe('the first screen before a project is chosen', () => {
  for (const projects of [[], [{ key: 'ITO', name: 'IT Operations' }]]) {
    const out = draw(FirstRun, { projects, busy: false, presentation: false, onSample: none, onOwn: none });
    it(`leads with the one button that works, with ${projects.length} projects`, () => {
      expect(out.match(/class="primary"/g)).toHaveLength(1);
      expect(out).toMatch(/<button class="primary"[^>]*>Create a starter project and load it/);
      expect(out).not.toMatch(/<button[^>]*disabled[^>]*>/);
    });
  }
});

describe('the clocks above the columns', () => {
  const product = { name: 'nodejs', label: 'Node.js', releases: [{ name: '20', label: '20', eolFrom: '2026-04-30', isEol: true }, { name: '24', label: '24', eolFrom: '2028-04-30', isEol: false }] } as any;
  const components = [...Array.from({ length: 3 }, (_, i) => ({ id: `p${i}`, name: `old ${i}`, product: 'nodejs', version: '20', matters: 'normal' as const })),
    ...Array.from({ length: 8 }, (_, i) => ({ id: `n${i}`, name: `new ${i}`, product: 'nodejs', version: '24', matters: 'normal' as const }))];
  const items = components.map((c) => evaluate(c, product, '2026-12-15', DEFAULT_SETTINGS));
  const out = draw(Board, { state: { components, settings: DEFAULT_SETTINGS, workItems: {}, doneItems: [] }, items, asOf: '2026-12-15', look: none, open: none, loading: false, products: {}, refresh: none });
  it('draws a ring for what needs a look, and counts the rest', () => {
    expect(out.split('class="clockbtn"').length - 1).toBe(3);
    expect(out).toContain('and 8 more with over 180 days left');
  });
});
