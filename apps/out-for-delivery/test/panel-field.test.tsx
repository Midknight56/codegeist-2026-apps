// Rule 48: on a work item whose project screens lack "Upstream fix", an administrator adds the field in one click from
// the panel itself: one primary button "Add to N screens", no project key to type and no "Check its screens" step first.
// The same two administrator resolvers do the work (fieldScreens, then addFieldToScreens), so no permission changes.
import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PanelFieldHint } from '../static/ui/src/Panel';

describe('rule 48: the field in one click from the panel', () => {
  it('shows one primary "Add to 2 screens" button and no key box or check step', () => {
    const html = renderToStaticMarkup(<PanelFieldHint field={{ projectKey: 'MOBL', missing: 2, screens: 2 }} />);
    expect(html).toMatch(/<button[^>]*class="primary"[^>]*>Add to 2 screens<\/button>/);
    expect(html).not.toContain('Check its screens');
    expect(html).not.toContain('<input');
  });
  it('one screen reads "Add to 1 screen"', () => {
    expect(renderToStaticMarkup(<PanelFieldHint field={{ projectKey: 'MOBL', missing: 1, screens: 3 }} />)).toContain('Add to 1 screen<');
  });
  it('the click calls the two administrator resolvers and nothing else', () => {
    const src = readFileSync(join(__dirname, '../static/ui/src/Panel.tsx'), 'utf8');
    const body = src.slice(src.indexOf('export function PanelFieldHint'));
    const calls = [...body.slice(0, body.indexOf('\n}\n')).matchAll(/call<[^>]*>\('(\w+)'|call\('(\w+)'/g)].map((m) => m[1] ?? m[2]);
    expect(calls).toEqual(['fieldScreens', 'addFieldToScreens']);
  });
});
