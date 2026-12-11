// A first visit shows the three screens that answer the question; the rest are one press away. The method says what a
// ticket in several releases does to the test.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Method, Tabs } from '../static/desk/src/App';

const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};

describe('the tabs on a first visit', () => {
  const out = draw(Tabs, { tab: 'bars', setTab: none, fresh: 1 });
  it('shows three and a way to the rest', () => {
    for (const t of ['Two bars', 'Heat map', 'New since last time', 'Public trackers', 'More']) expect(out).toContain(t);
    for (const t of ['Unsorted tickets', 'Method', 'Settings']) expect(out).not.toContain(t);
  });
  it('shows the rest while one of them is open', () => {
    const open = draw(Tabs, { tab: 'method', setTab: none, fresh: 0 });
    for (const t of ['Unsorted tickets', 'Method', 'Public trackers', 'Settings']) expect(open).toContain(t);
  });
});

describe('the method', () => {
  it('says what a ticket in several releases does', () => {
    const out = draw(Method, { rules: { floor: 3, minRatio: 2, minChi: 4 }, words: { row: { one: 'release', many: 'releases' }, col: { one: 'kind', many: 'kinds' } } });
    expect(out).toContain('counts once in each');
    expect(out).toContain('the releases then share tickets, so the test and the range read surer than they are');
  });
});
