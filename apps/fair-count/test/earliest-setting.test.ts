// "Earliest release only": a setting for tickets that name several releases, with the figure from the public trackers.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SettingsView } from '../static/desk/src/App';
import { DEFAULT_SETTINGS } from '../static/desk/src/model';

const draw = (earliest: boolean) => renderToStaticMarkup(React.createElement(SettingsView, {
  state: { settings: { ...DEFAULT_SETTINGS, source: 'jira', started: true, earliest }, book: {}, counted: null, canAdmin: true } as any,
  update: async () => true, onRemove: () => {}, onForget: () => {}, problem: null, busy: false, onCount: () => {},
}));

describe('the earliest release setting', () => {
  it('is a checkbox that says what it does and what it changed on real trackers', () => {
    const out = draw(false);
    expect(out).toContain('Count a ticket that names several releases once');
    expect(out).toContain('It is counted in the earliest release');
    expect(out).toContain('28% to 21%');
    expect(out).toContain('56 public Apache projects');
  });
  it('shows as ticked when it is on', () => {
    expect(draw(true)).toMatch(/<input type="checkbox" checked=""[^>]*\/> Count a ticket/);
    expect(draw(false)).not.toMatch(/<input type="checkbox" checked=""[^>]*\/> Count a ticket/);
  });
});
