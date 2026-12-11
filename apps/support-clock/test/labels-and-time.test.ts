// A file check names products as their makers do, and a read from the public list says its time as well as its day.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@cg/engine-support-clock';
import { checkAFile } from '../server/rovo';
import { Candidates, FileResult } from '../static/desk/src/App';

const product = { name: 'nodejs', label: 'Node.js', releases: [{ name: '20', label: '20', eolFrom: '2026-04-30', isEol: true }] } as any;
const deps = { components: async () => [], settings: async () => DEFAULT_SETTINGS, product: async () => product, today: () => '2026-12-15' } as any;
const none = () => {};

describe('the name of what was found', () => {
  it('is the maker\'s own, to the agent and on screen', async () => {
    const r = JSON.parse(await checkAFile(deps, { file: 'Dockerfile', text: 'FROM node:20' }));
    expect(r.found[0].label).toBe('Node.js');
    const out = renderToStaticMarkup(React.createElement(FileResult, { result: r }));
    expect(out).toContain('<strong>Node.js 20</strong>');
    expect(out).not.toContain('<strong>nodejs 20</strong>');
  });
});

describe('a read from the public list', () => {
  it('says the day and the time', () => {
    const list = [{ key: 'k', productSlug: 'nodejs', release: '20', name: 'x', proposal: { where: 'typed', version: '20', matters: 'normal' }, info: { url: 'https://endoflife.date/nodejs', readAt: '2026-12-08T22:41:07.000Z', product } }];
    const out = renderToStaticMarkup(React.createElement(Candidates, { list: list as any, index: [], asOf: '2026-12-15', onPick: none, onRelease: none, onName: none, onEdit: none, onAccept: none, onSkip: none }));
    expect(out).toContain('read 8 Dec 2026 at 22:41 UTC');
  });
});
