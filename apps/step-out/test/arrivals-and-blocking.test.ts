// A request is looked at when it arrives, and the block before the click.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { mem, world } = vi.hoisted(() => ({
  mem: new Map<string, unknown>(),
  world: { props: new Map<string, unknown>(), writes: [] as { method: string; path: string; body: any }[], fieldApprovers: {} as Record<string, string[]>, pushed: [] as any[], searched: [] as string[], found: [] as string[], teams: [] as string[], graphAsked: 0 },
}));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
vi.mock('@forge/bridge', () => ({ invoke: async () => ({}), router: { navigate: async () => {} }, view: { getContext: async () => ({}) }, rovo: { isEnabled: async () => true, open: async () => {} } }));
vi.mock('@forge/events', () => ({ Queue: class { async push(x: any) { world.pushed.push(x.body); } } }));
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  const ok = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });
  return {
    ...real,
    teamworkGraph: async () => (world.graphAsked++, { atlassianUserInTeams: { edges: world.teams.map((id) => ({ node: { id } })) }, atlassianTeamMembers: { edges: [] } }),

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
      const put = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)$/);
      if (method === 'PUT' && put) { world.fieldApprovers[put[1]] = (body.fields.customfield_1 ?? []).map((u: any) => u.accountId); return ok({}, 204); }
      if (path === '/rest/api/3/field') return ok([{ id: 'customfield_1', name: 'Approvers', custom: true, schema: { type: 'array', items: 'user' } }]);
      const get = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\?fields=/);
      if (get) return ok({ fields: { summary: 'A purchase', customfield_1: (world.fieldApprovers[get[1]] ?? []).map((accountId) => ({ accountId })) } });
      if (path === '/rest/api/3/search/jql') { world.searched.push(body.jql); return ok({ issues: world.found.map((key) => ({ key })) }); }
      if (path.startsWith('/rest/api/3/user/bulk?')) return ok({ values: new URLSearchParams(path.split('?')[1]).getAll('accountId').map((a) => ({ accountId: a, displayName: a })) });
      return ok({});
    },
  };
});

import { handOver, panelFor } from '../src/panel';
import { handler } from '../src/resolvers';
import { onIssueChanged, warnConsumer } from '../src/warn';
import { teamMates } from '../src/graph';
import { DEFAULT_SETTINGS, getDecls, logEntries, saveDecls, saveSettings, setDeputy, setKeepers } from '../src/store';
import { copy } from '../static/ui/src/copy';

const call = (functionKey: string, payload: object, accountId: string) => handler({ call: { functionKey, payload }, context: { extension: { issue: { key: 'PG-1' } } } } as any, { principal: { accountId } } as any) as Promise<any>;
const decl = (person: string, more: object = {}) => ({ id: `d-${person}`, person, counterparty: 'Acme', otherNames: [] as string[], kind: 'ownership' as const, share: 40, since: '2026-01-01', ...more });
const file = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const item = (key: string, approvers: string[]) => { world.props.set(`${key}:stepout.counterparty`, 'Acme'); world.fieldApprovers[key] = approvers; };
const page = () => file('static/ui/src/Page.tsx');

beforeEach(async () => {
  mem.clear();
  Object.assign(world, { props: new Map(), writes: [], fieldApprovers: {}, pushed: [], searched: [], found: [], teams: [] });
  await setKeepers(['keeper']);
  await saveDecls('dana', [decl('dana')]);
});

describe('a request that arrives with its vendor and approvers is looked at', () => {
  it('on the day it is made, not only when it changes', async () => {
    expect(file('manifest.yml')).toContain('avi:jira:created:issue');
    await onIssueChanged({ eventType: 'avi:jira:created:issue', issue: { key: 'PG-1' } });
    expect(world.pushed).toEqual([{ key: 'PG-1' }]);
  });
  it('but nothing is queued while nobody has declared anything', async () => {
    mem.clear();
    await onIssueChanged({ eventType: 'avi:jira:created:issue', issue: { key: 'PG-1' } });
    expect(world.pushed).toEqual([]);
  });
});

describe('"block before the click" blocks the approval itself', () => {
  beforeEach(async () => { await saveSettings({ ...DEFAULT_SETTINGS, autoExclude: true }); await setDeputy('dana', ['omar']); item('PG-1', ['dana']); });
  it('hands over by itself: off the Approvers field, the deputy on, kept out, said and logged', async () => {
    await warnConsumer({ body: { key: 'PG-1' } });
    expect(world.fieldApprovers['PG-1']).toEqual(['omar']);
    expect(world.props.get('PG-1:stepout.excluded')).toEqual(['dana']);
    expect(JSON.stringify(world.writes.find((w) => w.path.endsWith('/comment'))?.body)).toContain('An approver stepped out. omar decides instead.');
    expect((await logEntries('2000-01-01')).map((e) => [e.how, e.out, e.in])).toEqual([['automatic', ['dana'], ['omar']]]);
    expect((await panelFor('PG-1', 'rosa')).line).toBe('An approver stepped out. omar decides instead.');
  });
  it('with nobody to take it, keeps the person out and moves nothing', async () => {
    await setDeputy('dana', []);
    await saveSettings({ ...DEFAULT_SETTINGS, autoExclude: true, rules: { ...DEFAULT_SETTINGS.rules, keeperIsDeputy: false } });
    await warnConsumer({ body: { key: 'PG-1' } });
    expect(world.fieldApprovers['PG-1']).toEqual(['dana']);
    expect(world.props.get('PG-1:stepout.excluded')).toEqual(['dana']);
  });
  it('off, it moves nothing', async () => {
    await saveSettings(DEFAULT_SETTINGS);
    await warnConsumer({ body: { key: 'PG-1' } });
    expect(world.fieldApprovers['PG-1']).toEqual(['dana']);
  });
  it('the setting says what it now does', () => expect(page()).toContain('hand over by itself'));
});

describe('a new declaration is checked against work already open', () => {
  it('queued the same for every declaration, whatever it matches', async () => {
    await call('addDeclaration', { counterparty: 'Nobody Ltd', kind: 'other', since: '2026-01-01' }, 'nia');
    expect(world.pushed).toEqual([{ person: 'nia' }]);
  });
  it('looks at the open work that names the person', async () => {
    await setDeputy('dana', ['omar']);
    await saveSettings({ ...DEFAULT_SETTINGS, autoExclude: true });
    item('PG-4', ['dana']);
    world.found = ['PG-4'];
    await warnConsumer({ body: { person: 'dana' } });
    expect(world.searched[0]).toBe('cf[1] = "dana" AND statusCategory != Done');
    expect(world.fieldApprovers['PG-4']).toEqual(['omar']);
  });
});

describe('a person who hands over sees the same thing whether someone could take it or not', () => {
  const after = async (deputies: string[]) => {
    mem.clear();
    Object.assign(world, { props: new Map(), fieldApprovers: {} });
    await setKeepers(['keeper']);
    await saveDecls('dana', [decl('dana')]);
    await saveDecls('keeper', [decl('keeper')]);
    await setDeputy('dana', deputies);
    item('PG-1', ['dana']);
    await handOver('PG-1', 'dana');
    const v = await panelFor('PG-1', 'dana');
    return { line: v.line, approvers: v.approvers, hidden: v.approversHidden, leaving: v.leaving, valid: v.valid, can: v.canHandOver };
  };
  it('field for field', async () => {
    expect(await after([])).toEqual(await after(['omar']));
  });
});

describe('the sample screens keep the promise of the live ones', () => {
  it('a bystander sees nothing about a request nobody has handed over', () => {
    expect(page()).not.toMatch(/panelLine\(r, viewer, cast\.keepers, cast\.names, true\)/);
    expect(page()).toContain('const announced = r.valid;');
  });
});

describe('an empty team list is an answer, not a failure', () => {
  it('says nothing could not be read', async () => {
    expect((await teamMates(['rosa'])).couldNotRead).toBeNull();
  });
});

describe('when the app acts by itself it does not ask for teams', () => {
  it('Atlassian gives an app on its own no way to read them, so nothing is asked or logged', async () => {
    const { withApp } = await import('../src/jira');
    world.graphAsked = 0;
    expect((await withApp(() => teamMates(['rosa']))).couldNotRead).toBeNull();
    expect(world.graphAsked).toBe(0);
  });
});

describe('ending a declaration takes a real day, not before it began', () => {
  const end = (until: string) => call('endDeclaration', { id: 'd-dana', until }, 'dana');
  it('refuses a day that does not exist', async () => { await expect(end('2026-02-31')).rejects.toThrow('real day'); });
  it('refuses an end before the start', async () => { await expect(end('2025-12-01')).rejects.toThrow('before it began'); });
  it('takes the same day twice without complaint', async () => {
    await end('2026-03-01');
    await end('2026-03-01');
    expect((await getDecls('dana'))[0].until).toBe('2026-03-01');
  });
});

describe('the keeper can order deputies, search the register and read every table', () => {
  it('a new deputy goes last, and each can move', () => {
    expect(page()).not.toContain('[deputy!.accountId, ...');
    expect(page()).toContain('>Up</button>');
  });
  it('the register has a search and a filter', () => {
    expect(page()).toContain('aria-label="Search the register"');
    expect(page()).toContain('aria-label="Show"');
  });
  it('every table has headings', () => expect(page()).not.toContain('<table className="table"><tbody>'));
  it('the look back says first when no field holds the vendor', () => expect(page()).toContain('No field holds the vendor yet'));
});

describe('the first screen offers the same ways in, in either view', () => {
  it('three, in plain words', () => {
    const c = copy(true);
    expect(c.sampleChoice?.button).toBeTruthy();
    expect(c.projectChoice?.button).toBeTruthy();
    expect(c.sampleBanner).toBeNull();
  });
});

describe('the guide describes the colours as they are', () => {
  it('step 11', () => expect(file('JUDGES.md')).not.toContain('The red line is gone'));
});
