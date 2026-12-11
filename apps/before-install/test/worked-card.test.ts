// The first screen shows a worked result before anything is loaded. Every line of it is a finding the engine really gives
// for garden-utils 2.3.1 against 2.3.0, so the picture on the first screen can never drift from the engine.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { analyse, createRegistry } from '@cg/engine-before-install';
import { gardenFetch, GARDEN } from '@cg/engine-before-install/fixtures';
import { FirstRun } from '../static/desk/src/App';
import { WORKED } from '../static/desk/src/model';

describe('the worked card on the first screen', () => {
  it('every line is a finding of the engine, in the same file at the same line, and new', async () => {
    const { cur, prev } = await createRegistry({ fetch: gardenFetch() }).pair(GARDEN, '2.3.1');
    const check = analyse(cur, prev);
    expect(WORKED.line).toBe(check.line);
    for (const row of WORKED.rows) {
      const hit = check.findings.find((f) => f.rule === row.rule && f.file === row.file && f.line === row.line && f.isNew);
      expect(hit, `${row.rule} ${row.file}:${row.line}`).toBeTruthy();
    }
  });
  it('is on the first screen, above the buttons, with the example named as the thing to press', () => {
    const out = renderToStaticMarkup(React.createElement(FirstRun as any, { projects: [], busy: false, presentation: false, isAdmin: true, onSample: () => {}, onOwn: () => {} }));
    expect(out).toContain(WORKED.line);
    expect(out).toContain('scripts/setup.js:14');
    expect(out.indexOf(WORKED.line)).toBeLessThan(out.indexOf('Create a starter project and load it'));
    expect(out).toContain('Press the first button to open this example');
  });
});
