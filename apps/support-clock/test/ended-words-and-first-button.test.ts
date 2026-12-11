// A past date reads "Ended 229 days ago", never "-229". The starter button comes before the choice of a project.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FirstRun } from '../static/desk/src/App';
import { daysWords } from '../static/desk/src/model';

describe('days left, in words', () => {
  it('a past date says how long ago it ended', () => {
    expect(daysWords(-229)).toBe('Ended 229 days ago');
    expect(daysWords(-1)).toBe('Ended 1 day ago');
  });
  it('today, tomorrow and later', () => {
    expect(daysWords(0)).toBe('Ends today');
    expect(daysWords(1)).toBe('1 day left');
    expect(daysWords(45)).toBe('45 days left');
  });
  it('no date says so', () => {
    expect(daysWords(null)).toBe('no date');
    expect(daysWords(undefined)).toBe('no date');
  });
});

describe('the first screen', () => {
  const out = renderToStaticMarkup(React.createElement(FirstRun as any, { projects: [{ key: 'ITO', name: 'IT Operations' }], busy: false, presentation: false, onSample: () => {}, onOwn: () => {} }));
  it('offers the starter button before the list of projects', () => {
    expect(out.indexOf('Create a starter project and load it')).toBeGreaterThan(-1);
    expect(out.indexOf('Create a starter project and load it')).toBeLessThan(out.indexOf('Project for the upgrade work items'));
  });
});
