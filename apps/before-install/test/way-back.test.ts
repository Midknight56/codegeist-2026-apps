// With the starter data removed, Settings offers it again, also on a site with no project left.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SettingsView } from '../static/desk/src/App';
import { emptyState } from '../static/desk/src/model';

const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};

describe('a way back to the starter data', () => {
  const props = { save: none, onSample: none, onRemove: none, onForget: none, problem: null, busy: false };
  it('offers to make a starter project when there is none of our own', () => {
    const out = draw(SettingsView, { ...props, projects: [], state: { ...emptyState(), isAdmin: true } });
    expect(out).toContain('Load the starter data');
    expect(out).toContain('Create a starter project and load it');
  });
});
