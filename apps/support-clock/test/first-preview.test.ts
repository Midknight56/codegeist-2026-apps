// The first screen shows what the app will say before anything is chosen or loaded.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FirstRun } from '../static/desk/src/App';

const none = () => {};
const out = renderToStaticMarkup(React.createElement(FirstRun, { projects: [], busy: false, presentation: false, onSample: none, onOwn: none }));

describe('the first screen', () => {
  it('shows the line of the board and the answer of a file check, as examples', () => {
    expect(out).toContain('For example:');
    expect(out).toContain('14 past support with nobody&#x27;s name on it.');
    expect(out).toContain('Do not use. Support ended and nobody has signed for it.');
  });
  it('shows it before the project is asked for', () => {
    expect(out.indexOf('For example:')).toBeLessThan(out.indexOf('Project for the upgrade work items'));
  });
});
