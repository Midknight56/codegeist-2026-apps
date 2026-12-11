// The first look at a new starter project must show a step out, on the panel and from the agent (seen live, 8 Dec 2026: it showed nothing).
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mem, world } = vi.hoisted(() => ({ mem: new Map<string, unknown>(), world: { props: new Map<string, unknown>(), graph: 0, held: new Set<string>(), made: false } }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
vi.mock('@forge/events', () => ({ Queue: class { async push() {} } }));
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  const ok = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
  return {
    ...real,
    teamworkGraph: async () => { world.graph++; return {}; },
    jira: async (p: any, init: any = {}) => {
      const path = String(p.value_ ?? p.value ?? p);
      const method = init.method ?? 'GET';
      const body = init.body ? JSON.parse(init.body) : undefined;
      if (path.endsWith('/permissions/check')) return ok({ globalPermissions: ['ADMINISTER'] });
      const prop = path.match(/^\/rest\/api\/3\/issue\/([A-Z0-9]+-\d+)\/properties\/(.+)$/);
      if (prop) {
        const k = `${prop[1]}:${prop[2]}`;
        if (method === 'PUT') { world.props.set(k, body); return ok({}); }
        if (method === 'DELETE') { world.props.delete(k); return ok({}, 204); }
        return world.props.has(k) ? ok({ value: world.props.get(k) }) : ok({}, 404);
      }
      if (method === 'GET' && /\/project\/[A-Z0-9]+$/.test(path)) return world.made ? ok({ key: 'STO', description: '[Made by the Step Out sample]' }) : ok({}, 404);
      if (method === 'POST' && path.endsWith('/project')) { world.made = true; return ok({ key: 'STO', id: 1 }, 201); }
      if (path.includes('issueTypes')) return ok({ issueTypes: [{ id: '1', subtask: false }] });
      if (method === 'POST' && path.endsWith('/issue')) { world.held.add('STO-1'); return ok({ key: 'STO-1' }, 201); }
      if (path.endsWith('/roledetails')) return ok([{ id: 2, name: 'Administrators' }]);
      if (path.endsWith('/search/jql')) return ok({ issues: [...world.held].map((key) => ({ key })) });
      if (method === 'DELETE' && path.includes('/project/')) { world.made = false; world.held.clear(); return ok({}, 204); }
      if (path === '/rest/api/3/field') return ok([]);
      if (path.includes('?fields=')) return ok({ fields: { summary: 'Approve the Northwind Ltd order' } });
      if (path.startsWith('/rest/api/3/user?')) return path.includes('sample') ? ok({}, 404) : ok({ displayName: 'The maker' });
      return ok({});
    },
  };
});

import { handler } from '../src/resolvers';
import { whoCanApprove } from '../src/actions';
import { panelFor } from '../src/panel';
import { askedIds, getDeputies, getKeepers, heldAccounts, setKeepers } from '../src/store';

const call = (functionKey: string, payload: object = {}, accountId = 'maker-1') =>
  handler({ call: { functionKey, payload }, context: { extension: { issue: { key: 'STO-1' } } } } as any, { principal: { accountId } } as any) as Promise<any>;
const LINE = /^You must step out\. You declared a 12% share in Northwind Ltd on \d{1,2} \w{3} \d{4}\. Dana must step out\. Declared a 12% share in Northwind Ltd on \d{1,2} \w{3} \d{4}\. Omar decides instead\.$/;

beforeEach(() => { mem.clear(); Object.assign(world, { props: new Map(), graph: 0, held: new Set(), made: false }); });

describe('a new starter project shows a real step out at once', () => {
  it('on the panel, for the person who made it', async () => {
    await call('makeSampleProject');
    const v = await panelFor('STO-1', 'maker-1');
    expect(v.line).toMatch(LINE);
    expect([v.canHandOver, v.leaving, v.leavingAlso, v.incoming, v.approvers]).toEqual([true, 'Dana', 'You', 'Omar', ['Dana', 'The maker']]);
    expect(v.couldNotRead).toBeNull();
    expect(world.graph).toBe(0);
  });
  it('and from the agent', async () => {
    await call('makeSampleProject');
    const out = JSON.parse(await whoCanApprove({ issueKey: 'STO-1' }, { principal: { accountId: 'maker-1' } }));
    const d = out.data ?? out;
    expect(d.line).toMatch(LINE);
    expect(d.decidesInstead).toEqual(['Omar']);
  });
  it('the maker becomes the keeper only when there is none', async () => {
    await call('makeSampleProject');
    expect(await getKeepers()).toEqual(['maker-1']);
    await call('removeSample');
    await setKeepers(['someone-else']);
    await call('makeSampleProject');
    expect(await getKeepers()).toEqual(['someone-else']);
  });
  it('hand over works on it', async () => {
    await call('makeSampleProject');
    await call('handOver');
    expect(world.props.get('STO-1:stepout.approvers')).toEqual(['sample-omar']);
    expect((await call('log')).handOvers[0]).toMatchObject({ out: ['Dana', 'The maker'], in: ['Omar'] });
    expect(world.props.get('STO-1:stepout.excluded')).toEqual(['sample-dana', 'maker-1']);
  });
  it('the two made up people are never asked in the round, nor reported as accounts', async () => {
    await call('makeSampleProject');
    expect(await askedIds(2026)).toEqual(['maker-1']);
    expect((await heldAccounts()).map((h) => h.id)).not.toContain('sample-dana');
    expect((await heldAccounts()).map((h) => h.id)).not.toContain('sample-omar');
  });
  it('the maker is an approver with a made up 12% interest, and "Remove the starter" takes only that declaration away', async () => {
    mem.set('decl:maker-1', [{ id: 'd-own', person: 'maker-1', counterparty: 'Other Ltd', otherNames: [], kind: 'ownership', share: 30, since: '2026-01-01' }]);
    await call('makeSampleProject');
    expect(world.props.get('STO-1:stepout.approvers')).toEqual(['sample-dana', 'maker-1']);
    expect((mem.get('decl:maker-1') as any[]).map((d) => d.id)).toEqual(['d-own', 'd-sample-case-own']);
    await call('removeSample');
    expect((mem.get('decl:maker-1') as any[]).map((d) => d.id)).toEqual(['d-own']);
  });
  it('with nothing else declared, removing the sample leaves no declaration of the maker', async () => {
    await call('makeSampleProject');
    await call('removeSample');
    expect(mem.has('decl:maker-1')).toBe(false);
    expect(mem.has('declidx:maker-1')).toBe(false);
  });
  it('"Remove the starter" takes them out again, with their log lines', async () => {
    await call('makeSampleProject');
    await call('handOver');
    await call('removeSample');
    expect([...mem.keys()].filter((k) => k.includes('sample-') || k.startsWith('log:'))).toEqual([]);
    expect(await getDeputies()).toEqual({});
  });
});
