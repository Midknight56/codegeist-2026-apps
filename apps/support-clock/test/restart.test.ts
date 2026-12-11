// A person who removed or forgot the sample can load it again, and another app's starter project is not led with.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FirstRun, SampleAgain } from '../static/desk/src/App';
import { onlyStarters, withSample } from '../static/desk/src/model';

const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};
const theirs = [{ key: 'FPDEMO', name: 'First Pass starter' }, { key: 'BIDEMO', name: 'Before Install starter' }];

describe('the first screen on a site that only has other starter projects', () => {
  it('knows it', () => {
    expect(onlyStarters(theirs)).toBe(true);
    expect(onlyStarters([])).toBe(true);
    expect(onlyStarters([...theirs, { key: 'OPS', name: 'Operations' }])).toBe(false);
    expect(onlyStarters([{ key: 'SCDEMO', name: 'Support Clock starter' }])).toBe(false);
  });
  it('leads with a project of its own', () => {
    const out = draw(FirstRun, { projects: theirs, busy: false, presentation: false, onSample: none, onOwn: none });
    expect(out).toMatch(/<button class="primary"[^>]*>Create a starter project/);
    expect(out).not.toMatch(/<option value="FPDEMO" selected/);
  });
  it('offers their project beside a project of its own', () => {
    const out = draw(FirstRun, { projects: [{ key: 'OPS', name: 'Operations' }], busy: false, presentation: false, onSample: none, onOwn: none });
    expect(out).toContain('Operations (OPS)');
    expect(out).toContain('choose one of your projects below');
  });
});

describe('loading again from Settings', () => {
  it('offers the button and a project', () => {
    const out = draw(SampleAgain, { projects: [{ key: 'OPS', name: 'Operations' }], chosen: 'OPS', busy: false, isAdmin: true, onSample: none });
    expect(out).toContain('Load the starter data');
    expect(out).toContain('Operations (OPS)');
  });
  it('keeps what the person added', () => {
    const mine = { id: 'u-1', name: 'mine', product: 'nodejs', version: '22', matters: 'high' as const };
    const old = { id: 'c01', name: 'left over', product: 'nodejs', version: '20', matters: 'low' as const };
    const all = withSample([mine, old]);
    expect(all.filter((c) => c.id === 'u-1')).toHaveLength(1);
    expect(all.filter((c) => c.id === 'c01')).toHaveLength(1);
    expect(all.find((c) => c.id === 'c01')!.name).not.toBe('left over');
    expect(all.length).toBe(62);
  });
});
