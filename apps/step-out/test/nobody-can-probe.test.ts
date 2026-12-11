// Nobody but the keeper learns anything about another person's declaration, not even by the work done.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mem, reads } = vi.hoisted(() => ({ mem: new Map<string, unknown>(), reads: [] as string[] }));
vi.mock('@forge/kvs', async () => {
  const fake = (await import('./fake-kvs')).fakeKvs(mem);
  return { ...fake, kvs: { ...fake.kvs, get: async (k: string) => { reads.push(k); return mem.get(k); } } };
});
const props = new Map<string, unknown>();
const graphCalls = vi.fn();
vi.mock('../src/graph', () => ({ teamMates: async (...a: unknown[]) => { graphCalls(...a); return { ids: [], couldNotRead: null }; } }));
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  return {
    ...real,
    jira: async (p: unknown, init?: { method?: string; body?: string }) => {
      const path = (p as any).value_ ?? (p as any).value ?? String(p);
      const ok = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });
      const prop = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/properties\/(.+)$/);
      if (prop) {
        const k = `${prop[1]}:${prop[2]}`;
        if (init?.method === 'PUT') { props.set(k, JSON.parse(init.body!)); return ok({}); }
        return props.has(k) ? ok({ value: props.get(k) }) : ok({}, 404);
      }
      if (path === '/rest/api/3/field') return ok([]);
      if (path.startsWith('/rest/api/3/issue/') && path.includes('?fields=')) return ok({ fields: { summary: 'A purchase' } });
      if (path.startsWith('/rest/api/3/user?')) return ok({}, 404);
      return ok({});
    },
  };
});

import { panelFor, handOver } from '../src/panel';
import { handler } from '../src/resolvers';

const call = (functionKey: string, payload: object = {}, accountId = 'snoop') =>
  handler({ call: { functionKey, payload }, context: { extension: { issue: { key: 'PG-1' } } } } as any, { principal: { accountId } } as any);

const decl = (person: string, firm = 'Probe Co') => ({ id: `d-${person}`, person, counterparty: firm, kind: 'ownership', share: 40, since: '2026-01-01' });
const issue = (over: { approvers?: string[]; needed?: number; firm?: string } = {}) => {
  props.set('PG-1:stepout.approvers', over.approvers ?? ['target']);
  props.set('PG-1:stepout.needed', over.needed ?? 1);
  props.set('PG-1:stepout.counterparty', over.firm ?? 'Probe Co');
};
const shown = (v: any) => ({ line: v.line, valid: v.valid, decides: v.decides, canHandOver: v.canHandOver, noted: v.noted, mustStepOut: v.mustStepOut, couldNotRead: v.couldNotRead });

beforeEach(() => {
  mem.clear(); props.clear(); reads.length = 0; graphCalls.mockClear();
  mem.set('keepers', ['keeper']);
});

/** Runs a view with and without the target's declaration. Both must be the same, in what is shown and in what is read. */
async function sameEitherWay(setup: () => void, viewer: string) {
  const run = async (targetDeclares: boolean) => {
    mem.clear(); props.clear(); mem.set('keepers', ['keeper']);
    setup();
    if (targetDeclares) mem.set('decl:target', [decl('target')]);
    reads.length = 0; graphCalls.mockClear();
    const view = shown(await panelFor('PG-1', viewer));
    return { view, reads: [...reads].sort(), graph: graphCalls.mock.calls.length };
  };
  const without = await run(false);
  const withIt = await run(true);
  expect(withIt).toEqual(without);
  return withIt;
}

describe('a viewer who is neither keeper nor approver', () => {
  it('gets the same answer and the same work whether the approver has a declaration, when the rule needs more people than are named', async () => {
    const r = await sameEitherWay(() => issue({ needed: 2 }), 'snoop');
    expect(r.view.valid).toBe(false);
    expect(r.view.line).toMatch(/needs 2 approvals/);
  });
  it('the same when the number needed is met', async () => {
    const r = await sameEitherWay(() => issue({ needed: 1 }), 'snoop');
    expect(r.view).toMatchObject({ line: '', valid: true });
  });
  it('reads no declaration at all and asks the graph nothing', async () => {
    const r = await sameEitherWay(() => issue(), 'snoop');
    expect(r.reads.filter((k) => k.startsWith('decl:'))).toEqual([]);
    expect(r.graph).toBe(0);
  });
});

describe('an approver who is not the keeper', () => {
  it('with no interest of their own reads only their own list, and learns nothing about a co-approver', async () => {
    const r = await sameEitherWay(() => issue({ approvers: ['snoop', 'target'], needed: 2 }), 'snoop');
    expect(r.reads.filter((k) => k.startsWith('decl:'))).toEqual(['decl:snoop']);
    expect(r.view).toMatchObject({ line: '', valid: true, mustStepOut: false });
  });
  it('who must step out learns their own reason, and still nothing about a co-approver', async () => {
    const r = await sameEitherWay(() => { issue({ approvers: ['snoop', 'target'], needed: 2 }); mem.set('decl:snoop', [decl('snoop')]); }, 'snoop');
    expect(r.view.line).toMatch(/^You must step out\./);
    expect(r.reads).not.toContain('decl:target');
  });
  it('hands over with the same result whether the co-approver has a declaration', async () => {
    const run = async (targetDeclares: boolean) => {
      mem.clear(); props.clear(); mem.set('keepers', ['keeper']);
      issue({ approvers: ['snoop', 'target'], needed: 2 });
      mem.set('decl:snoop', [decl('snoop')]);
      mem.set('deputies', { snoop: ['omar'] });
      if (targetDeclares) mem.set('decl:target', [decl('target')]);
      const v = await handOver('PG-1', 'snoop');
      return { view: shown(v), approvers: props.get('PG-1:stepout.approvers') };
    };
    const without = await run(false);
    expect(await run(true)).toEqual(without);
    expect(without.approvers).toEqual(['target', 'omar']);
  });
});

describe('the one allowed line after a hand over', () => {
  async function handedOver() {
    issue({ approvers: ['dana'], needed: 1, firm: 'Northwind' });
    mem.set('decl:dana', [decl('dana', 'Northwind')]);
    mem.set('deputies', { dana: ['omar'] });
    await handOver('PG-1', 'dana');
  }
  it('shows it to others, with no reason, firm or share, and reads no declaration', async () => {
    await handedOver();
    reads.length = 0;
    const v = await panelFor('PG-1', 'rosa');
    expect(v.line).toBe('An approver stepped out. The person who decides is set by the register keeper.');
    expect(v.line).not.toMatch(/Northwind|share|%/);
    expect(reads.filter((k) => k.startsWith('decl:'))).toEqual([]);
  });
  it('does not become a probe: change the vendor and the line is gone, whatever the new approver declared', async () => {
    const run = async (omarDeclares: boolean) => {
      mem.clear(); props.clear(); mem.set('keepers', ['keeper']);
      await handedOver();
      props.set('PG-1:stepout.counterparty', 'Probe Co');
      if (omarDeclares) mem.set('decl:omar', [decl('omar')]);
      return shown(await panelFor('PG-1', 'rosa'));
    };
    const without = await run(false);
    expect(await run(true)).toEqual(without);
    expect(without.line).toBe('');
  });
  it('is gone when the approvers change too', async () => {
    await handedOver();
    props.set('PG-1:stepout.approvers', ['someone-else']);
    expect((await panelFor('PG-1', 'rosa')).line).toBe('');
  });
});

describe('a person who is not the keeper cannot rearrange the work item', () => {
  it('adding themselves keeps the people already named', async () => {
    issue({ approvers: ['target'] });
    await call('setIssueData', { addMe: true });
    expect(props.get('PG-1:stepout.approvers')).toEqual(['target', 'snoop']);
  });
  it('may name the vendor only while there is none, and may not change how many are needed', async () => {
    issue({ firm: 'Northwind', needed: 2 });
    await expect(call('setIssueData', { counterparty: 'Probe Co' })).rejects.toThrow('Only the keeper can change the vendor');
    await expect(call('setIssueData', { needed: 1 })).rejects.toThrow('Only the keeper can change how many approvals');
    expect(props.get('PG-1:stepout.counterparty')).toBe('Northwind');
    props.delete('PG-1:stepout.counterparty');
    await call('setIssueData', { counterparty: 'Acme' });
    expect(props.get('PG-1:stepout.counterparty')).toBe('Acme');
  });
});
