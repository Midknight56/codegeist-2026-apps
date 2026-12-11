// Behaviour held here: the public trackers tab answers at once. Its slow sums are done ahead into public-cases.json,
// the file is what the sums give today, and no press on the tab runs them again.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import saved from '../static/desk/src/public-cases.json';

const calls = vi.hoisted(() => ({ blame: 0, cases: 0, kinds: 0 }));
vi.mock('../static/desk/src/model', async (real) => {
  const m: any = await real();
  return { ...m, blame: (...a: unknown[]) => { calls.blame += 1; return m.blame(...a); } };
});
vi.mock('../static/desk/src/public-compute', async (real) => {
  const m: any = await real();
  return {
    computePublicCases: () => { calls.cases += 1; return m.computePublicCases(); },
    computePublicKinds: (p: string) => { calls.kinds += 1; return m.computePublicKinds(p); },
  };
});

import { PublicExample } from '../static/desk/src/example';

describe('the saved public cases', () => {
  it('are what the sums give today (if this fails, run tools/make-public-cases.ts)', async () => {
    const real: any = await vi.importActual('../static/desk/src/public-compute');
    expect(saved).toEqual(JSON.parse(JSON.stringify(real.computePublicCases())));
    expect((saved as unknown[]).length).toBe(33);
  }, 120000);
});

describe('a press on the public trackers tab', () => {
  const press = (name: string, start: { project?: string; kind?: string; row?: string }) => it(name, () => {
    Object.assign(calls, { blame: 0, cases: 0, kinds: 0 });
    renderToStaticMarkup(React.createElement(PublicExample as any, { start }));
    expect(calls.cases).toBe(0);
    expect(calls.kinds).toBe(0);
    // the two bars on screen need one such sum, never one for each of the 33 cases
    expect(calls.blame).toBeLessThanOrEqual(1);
  }, 120000);
  press('opening the tab', {});
  press('picking a component', { project: 'KAFKA', kind: 'system tests' });
  press('picking another tracker', { project: 'FLINK' });
  press('clicking a bar', { project: 'KAFKA', kind: 'system tests', row: '3.8.0' });
});
