// The findings can be narrowed, and the decisions can be taken to pnpm too.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { analyse, createRegistry } from '@cg/engine-before-install';
import { gardenFetch } from '@cg/engine-before-install/fixtures';
import { Approved, Diff } from '../static/desk/src/App';
import { emptyState, narrow } from '../static/desk/src/model';

const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};
const checked = async () => { const { cur, prev } = await createRegistry({ fetch: gardenFetch() }).pair('garden-utils', '2.3.1'); return analyse(cur, prev); };

describe('the findings can be narrowed', () => {
  it('to the new ones, or to what runs at install', async () => {
    const all = (await checked()).findings;
    expect(narrow(all, 'new').every((f) => f.isNew)).toBe(true);
    expect(narrow(all, 'install').every((f) => f.atInstall)).toBe(true);
    expect(narrow(all, 'install').length).toBeGreaterThan(0);
    expect(narrow(all, 'all')).toHaveLength(all.length);
  });
  it('offers the three on the check', async () => {
    const out = draw(Diff, { check: await checked(), state: emptyState(), setError: none, refresh: none, setCheck: none, onCheck: none });
    for (const t of ['Everything', 'New only', 'Runs at install']) expect(out, t).toContain(t);
  });
});

describe('the approved tab', () => {
  it('has the lines for pnpm too', () => {
    const approval = { name: 'esbuild', version: '0.25.0', fingerprint: 'f', state: 'approved', installScript: true, reasons: {}, approver: 'A', at: '2026-12-01' };
    const out = draw(Approved, { state: { ...emptyState(), approvals: [approval] } });
    expect(out).toContain('pnpm-workspace.yaml');
    expect(out).toContain('esbuild@0.25.0: true');
  });
});
