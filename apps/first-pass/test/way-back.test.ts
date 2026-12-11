// With the starter data removed, the screens still offer it.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Desk, Settings } from '../static/desk/src/App';
import { emptyState } from '../static/desk/src/model';

const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};
const state = () => ({ ...emptyState(), settings: { stores: ['apple'], version: '', manual: {}, started: true }, canAdmin: true });

describe('a way back to the starter data', () => {
  it('on a release desk with no version', () => {
    expect(draw(Desk, { state: state(), items: [], versions: [], choose: none, update: none, go: none, onMake: none, onSample: none })).toContain('Load the starter data');
  });
  it('in the settings when none is loaded', () => {
    const out = draw(Settings, { state: state(), update: none, onRemove: none, onForget: none, onView: none, onSample: none, problem: null, busy: false });
    expect(out).toContain('Load the starter data');
  });
});
