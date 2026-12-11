// Behaviour held here: the real package of the starter data is read from the public registry, never from the built in
// copies; and an empty list says what to do next.
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { isExample } from '@cg/engine-before-install';
import { REAL } from '@cg/engine-before-install/fixtures';
import { Approved } from '../static/desk/src/App';

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');

describe('the real package', () => {
  it('is not one of the built in examples', () => {
    expect(REAL).toEqual({ name: 'esbuild', version: '0.25.12' });
    expect(isExample(REAL.name)).toBe(false);
  });
  it('opens without the starter mark, so the server reads the registry', () => {
    expect(app).toContain('open(row.name, row.version, row.sample && isExample(row.name))');
  });
});

describe('an empty list says what to do next', () => {
  it('Approved', () => {
    const out = renderToStaticMarkup(React.createElement(Approved, { state: { approvals: [], requests: [] } as any }));
    expect(out).toContain('Open a request, give each finding a reason and press Approve.');
  });
});

describe('the help page says what the starter data adds', () => {
  const help = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'docs', 'submission', 'before-install', 'help.md'), 'utf8');
  it('4 requests, one of them real', () => {
    expect(help).toContain('It adds 4 requests');
    expect(help).toContain('esbuild');
    expect(help).not.toContain('It adds 3 requests');
  });
});
