// The order of a hand over, who cannot decide, and the look back.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';

const { mem, world } = vi.hoisted(() => ({
  mem: new Map<string, unknown>(),
  world: { props: new Map<string, unknown>(), writes: [] as { path: string; body: any }[], fieldApprovers: [] as string[], mates: [] as string[], searches: [] as any[], pages: 1 },
}));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
vi.mock('@forge/bridge', () => ({ invoke: async () => ({}), router: { navigate: async () => {} }, view: { getContext: async () => ({}) } }));
vi.mock('../src/graph', () => ({ TEAMS_UNREAD: 'Could not read: teams.', teamMates: async () => ({ ids: world.mates, couldNotRead: null }) }));
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  const ok = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });
  return {
    ...real,
    jira: async (p: any, init: any = {}) => {
      const path = String(p.value_ ?? p.value ?? p);
      const body = init.body ? JSON.parse(init.body) : undefined;
      if (init.method && init.method !== 'GET') world.writes.push({ path, body });
      const prop = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/properties\/(.+)$/);
      if (prop) {
        const k = `${prop[1]}:${prop[2]}`;
        if (init.method === 'PUT') { world.props.set(k, body); return ok({}); }
        if (init.method === 'DELETE') { world.props.delete(k); return ok({}, 204); }
        return world.props.has(k) ? ok({ value: world.props.get(k) }) : ok({}, 404);
      }
      if (path === '/rest/api/3/field') return ok([{ id: 'customfield_1', name: 'Approvers', custom: true, schema: { type: 'array', items: 'user' } }, { id: 'customfield_2', name: 'Vendor', custom: true, schema: { type: 'string' } }, { id: 'summary', name: 'Summary', custom: false, schema: { type: 'string' } }, { id: 'customfield_3', name: 'Excluded approvers', custom: true, schema: { type: 'array', items: 'user' } }]);
      if (path.includes('?fields=')) return ok({ fields: { summary: 'A purchase', customfield_1: world.fieldApprovers.map((accountId) => ({ accountId })) } });
      if (path.startsWith('/rest/api/3/user?')) return ok({ displayName: path.split('=')[1] });
      if (path === '/rest/api/3/search/jql') {
        world.searches.push(body);
        const page = world.searches.length;
        return ok({ issues: Array.from({ length: 2 }, (_, i) => ({ key: `PG-${page}${i}`, fields: {} })), ...(page < world.pages ? { nextPageToken: `t${page}` } : {}) });
      }
      return ok({}, path.includes('/approval') ? 404 : 200);
    },
  };
});

import { handOver, panelFor } from '../src/panel';
import { handler } from '../src/resolvers';
import { lookBackLive } from '../src/lookback';
import { saveDecls, saveSettings, setDeputy, setKeepers, DEFAULT_SETTINGS } from '../src/store';
import { Door } from '../static/ui/src/Door';

const call = (functionKey: string, payload: object, accountId: string) => handler({ call: { functionKey, payload }, context: { extension: { issue: { key: 'PG-1' } } } } as any, { principal: { accountId } } as any) as Promise<any>;
const decl = (person: string, firm = 'Acme') => ({ id: `d-${person}-${firm}`, person, counterparty: firm, otherNames: [], kind: 'ownership' as const, share: 40, since: '2026-01-01' });
const file = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const item = (approvers: string[]) => { world.props.set('PG-1:stepout.counterparty', 'Acme'); world.props.set('PG-1:stepout.approvers', approvers); };

beforeEach(() => { mem.clear(); Object.assign(world, { props: new Map(), writes: [], fieldApprovers: [], mates: [], searches: [], pages: 1 }); });

describe('a person\'s own hand over follows the same order as the keeper\'s view', () => {
  beforeEach(async () => { await setKeepers(['keeper']); await saveDecls('dana', [decl('dana')]); item(['dana']); });
  it('takes a team mate with no interest before the keeper', async () => {
    world.mates = ['dana', 'omar'];
    await handOver('PG-1', 'dana');
    expect(world.props.get('PG-1:stepout.approvers')).toEqual(['omar']);
  });
  it('never gives it to a keeper who must also step out, or when the rules keep the keeper out', async () => {
    await saveDecls('keeper', [decl('keeper')]);
    await handOver('PG-1', 'dana');
    // Nobody can take it, so the list is left as it was (never empty) and the person is kept out.
    expect(world.props.get('PG-1:stepout.approvers')).toEqual(['dana']);
    item(['dana']);
    world.props.delete('PG-1:stepout.excluded');
    await saveDecls('keeper', []);
    await saveSettings({ ...DEFAULT_SETTINGS, rules: { ...DEFAULT_SETTINGS.rules, keeperIsDeputy: false } });
    await handOver('PG-1', 'dana');
    expect(world.props.get('PG-1:stepout.approvers')).toEqual(['dana']);
    expect(world.props.get('PG-1:stepout.excluded')).toEqual(['dana']);
  });
});

describe('who stepped out cannot decide', () => {
  beforeEach(async () => { await setKeepers(['keeper']); await saveDecls('dana', [decl('dana')]); await setDeputy('dana', ['omar']); item(['dana']); });
  it('is written on the work item, and a workflow rule reads it', async () => {
    await handOver('PG-1', 'dana');
    expect(world.props.get('PG-1:stepout.excluded')).toEqual(['dana']);
    expect(file('manifest.yml')).toMatch(/jira:workflowValidator:\n    - key: step-out-not-decide\n(      .+\n)+?      expression: "issue\.properties\['stepout\.excluded'\] == null \|\| !issue\.properties\['stepout\.excluded'\]\.includes\(user\.accountId\)"/);
  });
  it('is written to the field the keeper picked, for Jira\'s own "exclude approvers"', async () => {
    await saveSettings({ ...DEFAULT_SETTINGS, excludedFieldId: 'customfield_3' } as any);
    await handOver('PG-1', 'dana');
    expect(world.writes.find((w) => w.path === '/rest/api/3/issue/PG-1' && w.body.fields.customfield_3)?.body.fields.customfield_3).toEqual([{ accountId: 'dana' }]);
  });
});

describe('adding yourself on a work item that has Jira\'s own approvers field', () => {
  it('writes the field, not a property nobody reads', async () => {
    world.fieldApprovers = ['omar'];
    world.props.set('PG-1:stepout.counterparty', 'Acme');
    await call('setIssueData', { addMe: true }, 'rosa');
    expect(world.writes.find((w) => w.path === '/rest/api/3/issue/PG-1')?.body.fields.customfield_1).toEqual([{ accountId: 'omar' }, { accountId: 'rosa' }]);
  });
});

describe('the look back', () => {
  it('reads every page of requests changed this quarter, not the first hundred created in it', async () => {
    world.pages = 3;
    await lookBackLive();
    expect(world.searches.length).toBe(3);
    expect(world.searches[0].jql).toMatch(/^updated >= "\d{4}-\d{2}-\d{2}"/);
    expect(world.searches[1].nextPageToken).toBe('t1');
  });
});

describe('the yearly round and the register', () => {
  it('counts who answered "nothing new", who declared, and who has not answered', async () => {
    await setKeepers(['keeper']);
    await setDeputy('keeper', ['omar']);
    await call('addDeclaration', { counterparty: 'Acme', kind: 'ownership', share: 12, since: '2026-01-01' }, 'dana');
    await call('confirmNothing', {}, 'rosa');
    const r = await call('register', {}, 'keeper');
    const answered = r.round.filter((x: any) => x.answer).map((x: any) => x.person).sort();
    const not = r.round.filter((x: any) => !x.answer).map((x: any) => x.person).sort();
    expect(answered).toEqual(['dana', 'rosa']);
    expect(not).toEqual(['keeper', 'omar']);
    expect(r.rules.ownershipThresholdPercent).toBeDefined();
    expect(file('static/ui/src/Page.tsx')).not.toContain('isOpen(d, today, DEFAULT_RULES) && !d.noted })))} />\n      <h2>');
    expect(file('static/ui/src/Page.tsx')).toContain('isOpen(d, today, data.rules) && !d.noted');
  });
  it('remembers that two names are one firm for declarations made later', async () => {
    await setKeepers(['keeper']);
    mem.set('samename', [{ a: 'Harbour Catering', b: 'Harbour Catering Group', by: 'keeper', at: 'x' }]);
    await call('acceptSameName', { index: 0 }, 'keeper');
    await saveDecls('dana', [decl('dana', 'Harbour Catering Group')]);
    world.props.set('PG-1:stepout.counterparty', 'Harbour Catering');
    world.props.set('PG-1:stepout.approvers', ['dana']);
    expect((await panelFor('PG-1', 'dana')).mustStepOut).toBe(true);
  });
});

describe('what the person who must step out sees', () => {
  it('is not drawn as a dead end while they can hand over', async () => {
    await setKeepers(['keeper']);
    await saveDecls('dana', [decl('dana')]);
    item(['dana']);
    const v = await panelFor('PG-1', 'dana');
    expect([v.canHandOver, v.valid]).toEqual([true, true]);
  });
});

describe('the screens', () => {
  it('draw the person leaving, not an empty doorway', () => {
    expect(renderToStaticMarkup(createElement(Door, { out: 'Dana', inn: 'Omar' }))).toContain('>Dana<');
    expect(file('static/ui/src/styles.css')).not.toMatch(/\.out \{ opacity: 0; \}|translateX\(95px\); opacity: 0;/);
  });
  it('keep a long line beside the door', () => {
    expect(file('static/ui/src/styles.css')).toContain('.stage > div { flex: 1; min-width: 260px; }');
  });
  it('say when the teams could not be read', () => {
    expect(file('static/ui/src/Panel.tsx')).toContain('v.couldNotRead');
  });
  it('hold no dead button and no field id to type, and let a keeper name another keeper', () => {
    const page = file('static/ui/src/Page.tsx');
    expect(page).not.toContain('>Help me write it<');
    expect(page).not.toContain('customfield_10050');
    expect(page).toContain('Make a keeper');
    expect(page).toContain("invoke('fields')");
  });
  it('show the sample as a bystander sees it, never beside the person who stepped out', () => {
    expect(file('static/ui/src/Page.tsx')).toContain('const shownApprovers = reveal || !r.valid || !r.stepOut.length ? req.approvers : r.decides;');
  });
  it('offer the fields to pick from, to the keeper only', async () => {
    await setKeepers(['keeper']);
    await expect(call('fields', {}, 'snoop')).rejects.toThrow('Only the keeper');
    const f = await call('fields', {}, 'keeper');
    expect(f.text.map((x: any) => x.name)).toEqual(['Vendor']);
    expect(f.people.map((x: any) => x.name)).toEqual(['Approvers', 'Excluded approvers']);
  });
});

describe('the agent', () => {
  it('can be asked whether a route is valid', () => {
    const agent = file('manifest.yml').split('rovo:agent:')[1].split('rovo:skill:')[0];
    expect(agent).toContain('- route-is-valid');
  });
});
