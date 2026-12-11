// The release desk looks for unmerged work by itself, and a project with no version can make one.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Desk } from '../static/desk/src/App';
import { emptyState, worthLooking } from '../static/desk/src/model';

const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};
const item = (key: string, done: boolean, version: string) => ({ key, summary: 's', tags: [], done, version, versions: [version] });
const state = () => ({ ...emptyState(), settings: { stores: ['apple'], version: '2.4.0', manual: {} }, ledger: { app: 'first-pass', loadedAt: 'x', items: [] } });

describe('when to look in the graph by itself', () => {
  it('only when the version has finished work', () => {
    expect(worthLooking([item('A-1', true, '2.4.0')], '2.4.0')).toBe(true);
    expect(worthLooking([item('A-1', false, '2.4.0')], '2.4.0')).toBe(false);
    expect(worthLooking([item('A-1', true, '2.3.0')], '2.4.0')).toBe(false);
  });
});

describe('the release desk', () => {
  const props = { items: [], versions: [{ id: '1', name: '2.4.0', released: false }], choose: none, update: none, go: none, onMake: none };
  it('warns beside the stamp of finished work whose pull request is open', () => {
    const out = draw(Desk, { ...props, state: state(), pulls: ['A-7'] });
    expect(out).toContain('pull request still open');
    expect(out.indexOf('A-7')).toBeLessThan(out.indexOf('Manual checks'));
  });
  it('offers to make a version where there is none', () => {
    const out = draw(Desk, { ...props, versions: [], state: { ...state(), ledger: null, canAdmin: true }, pulls: [] });
    expect(out).toContain('Make a version');
  });
});
