// Near names are put to the person, typed approvers are remembered, and the round reminds.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { mem, world } = vi.hoisted(() => ({
  mem: new Map<string, unknown>(),
  world: { props: new Map<string, unknown>(), writes: [] as { method: string; path: string; body: any }[], pushed: [] as any[], pages: [] as string[][], done: [] as string[] },
}));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
vi.mock('@forge/bridge', () => ({ invoke: async () => ({}), router: {}, view: {}, rovo: {} }));
vi.mock('@forge/events', () => ({ Queue: class { async push(x: any) { world.pushed.push(x.body); } } }));
vi.mock('../src/graph', () => ({ TEAMS_UNREAD: 'x', teamMates: async () => ({ ids: [], couldNotRead: null }) }));
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  const ok = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });
  return {
    ...real,
    jira: async (p: any, init: any = {}) => {
      const path = String(p.value_ ?? p.value ?? p);
      const body = init.body ? JSON.parse(init.body) : undefined;
      const method = init.method ?? 'GET';
      if (method !== 'GET') world.writes.push({ method, path, body });
      const prop = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/properties\/(.+)$/);
      if (prop) {
        const k = `${prop[1]}:${prop[2]}`;
        if (method === 'PUT') { world.props.set(k, body); return ok({}); }
        if (method === 'DELETE') { world.props.delete(k); return ok({}, 204); }
        return world.props.has(k) ? ok({ value: world.props.get(k) }) : ok({}, 404);
      }
      if (path === '/rest/api/3/field') return ok([{ id: 'customfield_1', name: 'Approvers', custom: true }]);
      // This site's work item screen has no approvers field, so Jira refuses to write it and the app keeps the list.
      if (method === 'PUT' && /^\/rest\/api\/3\/issue\/[A-Z]+-\d+$/.test(path)) return ok({}, 400);
      const get = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\?fields=(.*)$/);
      if (get) return ok({ fields: { summary: 'A purchase', status: { statusCategory: { key: world.done.includes(get[1]) ? 'done' : 'new' } } } });
      if (path === '/rest/api/3/search/jql') {
        const at = Number(body.nextPageToken ?? 0);
        return ok({ issues: (world.pages[at] ?? []).map((key) => ({ key })), ...(world.pages[at + 1] ? { nextPageToken: String(at + 1) } : {}) });
      }
      if (path.startsWith('/rest/api/3/user/bulk?')) return ok({ values: new URLSearchParams(path.split('?')[1]).getAll('accountId').map((a) => ({ accountId: a, displayName: a })) });
      return ok({});
    },
  };
});

import { handler } from '../src/resolvers';
import { warnConsumer } from '../src/warn';
import { panelFor, setIssueData, loadIssue } from '../src/panel';
import { getDecls, getSettings, heldAccounts, eraseAccount, addToRoster, saveDecls, setKeepers, setRound } from '../src/store';

const call = (functionKey: string, payload: object, accountId: string) => handler({ call: { functionKey, payload }, context: { extension: { issue: { key: 'PG-1' } } } } as any, { principal: { accountId } } as any) as Promise<any>;
const decl = (person: string, counterparty: string, more: object = {}) => ({ id: `d-${person}`, person, counterparty, otherNames: [] as string[], kind: 'ownership' as const, share: 40, since: '2026-01-01', ...more });
const file = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const item = (key: string, vendor: string, approvers: string[]) => { world.props.set(`${key}:stepout.counterparty`, vendor); world.props.set(`${key}:stepout.approvers`, approvers); };
const notified = () => world.writes.filter((w) => w.path.endsWith('/notify')).map((w) => w.path.split('/')[5]);

beforeEach(async () => {
  mem.clear();
  Object.assign(world, { props: new Map(), writes: [], pushed: [], pages: [], done: [] });
  await setKeepers(['keeper']);
  await saveDecls('dana', [decl('dana', 'Northwind')]);
});

describe('a name that is nearly one the person declared is put to that person', () => {
  beforeEach(() => item('PG-1', 'Northwind Traders', ['dana', 'sam']));
  it('asks the approver about their own declaration, and decides nothing', async () => {
    const v = await panelFor('PG-1', 'dana');
    expect(v.nearOwn).toEqual(['Northwind']);
    expect(v.mustStepOut).toBe(false);
  });
  it('asks nobody else', async () => {
    expect((await panelFor('PG-1', 'sam')).nearOwn).toBeUndefined();
  });
  it('when they say it is the same firm, they must step out', async () => {
    const v = await call('myFirmToo', { declared: 'Northwind' }, 'dana');
    expect(v.mustStepOut).toBe(true);
    expect((await getDecls('dana'))[0].otherNames).toEqual(['Northwind Traders']);
  });
  it('a person can only do this for a name that is near, and only on their own list', async () => {
    await expect(call('myFirmToo', { declared: 'Northwind' }, 'sam')).rejects.toThrow('no declaration');
    item('PG-1', 'Blue Harbour', ['dana']);
    await expect(call('myFirmToo', { declared: 'Northwind' }, 'dana')).rejects.toThrow('not close');
  });
});

describe('approvers typed into the panel are found again after a declaration', () => {
  it('the work item is remembered, and a new declaration warns', async () => {
    world.props.set('PG-7:stepout.counterparty', 'Northwind');
    await setIssueData('PG-7', { approvers: ['dana'] }, await loadIssue('PG-7', await getSettings()), await getSettings());
    await warnConsumer({ body: { person: 'dana' } });
    expect(notified()).toEqual(['PG-7']);
  });
  it('finished work is left alone', async () => {
    world.props.set('PG-7:stepout.counterparty', 'Northwind');
    await setIssueData('PG-7', { approvers: ['dana'] }, await loadIssue('PG-7', await getSettings()), await getSettings());
    world.done = ['PG-7'];
    await warnConsumer({ body: { person: 'dana' } });
    expect(notified()).toEqual([]);
  });
  it('the remembered list is reported to Atlassian and erased with the account', async () => {
    await setIssueData('PG-7', { approvers: ['zed'] }, await loadIssue('PG-7', await getSettings()), await getSettings());
    expect((await heldAccounts()).map((h) => h.id)).toContain('zed');
    await eraseAccount('zed');
    expect([...mem.keys()].filter((k) => k.includes('zed'))).toEqual([]);
  });
});

describe('more than 20 open work items are all looked at', () => {
  it('carries on in the next queued step', async () => {
    item('PG-1', 'Northwind', ['dana']);
    item('PG-2', 'Northwind', ['dana']);
    world.pages = [['PG-1'], ['PG-2']];
    await warnConsumer({ body: { person: 'dana' } });
    expect(world.pushed).toEqual([{ person: 'dana', page: '1', turn: 1 }]);
    await warnConsumer({ body: world.pushed[0] });
    expect(notified()).toEqual(['PG-1', 'PG-2']);
  });
});

describe('the yearly round reminds the person where they work', () => {
  beforeEach(() => item('PG-1', 'Apex', ['sam']));
  const year = new Date().getUTCFullYear();
  it('someone the keeper asks, who has not answered, reads it on the work item', async () => {
    await addToRoster(['sam']);
    expect((await panelFor('PG-1', 'sam')).roundDue).toBe(year);
  });
  it('not after they answered, and not someone who is not asked', async () => {
    expect((await panelFor('PG-1', 'sam')).roundDue).toBeUndefined();
    await addToRoster(['sam']);
    await setRound(year, 'sam', { at: `${year}-01-02`, nothingNew: true });
    expect((await panelFor('PG-1', 'sam')).roundDue).toBeUndefined();
  });
});

describe('the screens', () => {
  it('the keeper has one setup list', () => {
    const p = file('static/ui/src/Page.tsx');
    expect(p).toContain('function Setup(');
    for (const line of ['Set up in 3 steps', 'Ask your people, and name a deputy.', 'Say where the vendor is.', 'Block the change.']) expect(p).toContain(line);
  });
  it('after their own hand over a person is told what happens next, with no name and no reason', () => {
    expect(file('static/ui/src/Panel.tsx')).toContain('Nothing more is asked of you. The register keeper is sent a message. Your reason is not written on the work item.');
  });
});
