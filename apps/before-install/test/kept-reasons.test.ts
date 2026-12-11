// Approving an update asks for new reasons only for new lines: the rest are filled in from the approval of the version before.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { analyse, approve, carried, createRegistry, needsReason } from '@cg/engine-before-install';
import { gardenFetch, GARDEN } from '@cg/engine-before-install/fixtures';
import { Diff } from '../static/desk/src/App';
import { emptyState } from '../static/desk/src/model';

const check = async (version: string) => {
  const { cur, prev } = await createRegistry({ fetch: gardenFetch() }).pair(GARDEN, version);
  return analyse(cur, prev);
};

describe('reasons carried from the version before', () => {
  it('fill in each line that did not change, and no new one', async () => {
    const was = await check('2.3.0');
    const now = await check('2.3.1');
    const a = approve(was, Object.fromEntries(needsReason(was).map((f) => [f.id, `fine: ${f.rule}`])), 'Dana', '2026-12-01');
    expect(a.ok).toBe(true);
    const kept = carried(now, was, (a as any).approval.reasons);
    const same = needsReason(now).filter((f) => !f.isNew);
    expect(same.length).toBeGreaterThan(0);
    expect(Object.keys(kept).sort()).toEqual(same.map((f) => f.id).sort());
    for (const f of needsReason(now).filter((x) => x.isNew)) expect(kept[f.id]).toBeUndefined();
    // kept reasons alone never approve: the new lines still need their own
    expect(approve(now, kept, 'Dana', '2026-12-02').ok).toBe(false);
  });
});

describe('the approval form', () => {
  const none = () => {};
  const draw = (c: any) => renderToStaticMarkup(React.createElement(Diff, { check: c, state: { ...emptyState(), canApprove: true }, setError: none, refresh: none as any, setCheck: none, onCheck: none }));
  it('shows the kept reasons, says whose they were, and asks for the new ones', async () => {
    const now = await check('2.3.1');
    const old = needsReason(now).find((f) => !f.isNew)!;
    const out = draw({ ...now, kept: { from: '2.3.0', by: 'Dana Okafor', reasons: { [old.id]: 'Opens a local file.' } } });
    expect(out).toContain('value="Opens a local file."');
    expect(out).toContain('1 reason is filled in from the approval of 2.3.0 by Dana Okafor');
    expect(out).toContain(`Give a reason for the ${needsReason(now).length - 1} others.`);
  });
  it('says nothing about it when there is nothing to keep', async () => {
    expect(draw(await check('2.3.1'))).not.toContain('filled in from');
  });
});
