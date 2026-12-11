// Who stepped out cannot put themselves back, and the fields that may be picked.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { mem, world } = vi.hoisted(() => ({
  mem: new Map<string, unknown>(),
  world: { props: new Map<string, unknown>(), writes: [] as { method: string; path: string; body: any }[], vendorField: '', fieldApprovers: [] as string[], pushed: [] as any[] },
}));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
vi.mock('@forge/bridge', () => ({ invoke: async () => ({}), router: { navigate: async () => {} }, view: { getContext: async () => ({}) }, rovo: { isEnabled: async () => true, open: async () => {} } }));
vi.mock('@forge/events', () => ({ Queue: class { async push(x: unknown) { world.pushed.push(x); } } }));
vi.mock('../src/graph', () => ({ TEAMS_UNREAD: 'Could not read: teams.', teamMates: async () => ({ ids: [], couldNotRead: null }) }));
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
      if (path === '/rest/api/3/field') return ok([
        { id: 'customfield_1', name: 'Approvers', custom: true, schema: { type: 'array', items: 'user' } },
        { id: 'customfield_4', name: 'Owner', custom: true, schema: { type: 'user' } },
        { id: 'customfield_2', name: 'Vendor', custom: true, schema: { type: 'string' } },
      ]);
      if (path.includes('?fields=')) return ok({ fields: { summary: 'A purchase', customfield_1: world.fieldApprovers.map((accountId) => ({ accountId })), ...(world.vendorField ? { customfield_2: world.vendorField } : {}) } });
      if (path.startsWith('/rest/api/3/user?')) return ok({ displayName: path.split('=')[1] });
      return ok({});
    },
  };
});

import { handOver, panelFor } from '../src/panel';
import { handler } from '../src/resolvers';
import { onIssueChanged, warnConsumer } from '../src/warn';
import { eraseAccount, heldAccounts, saveDecls, saveSettings, setDeputy, setKeepers, DEFAULT_SETTINGS } from '../src/store';

const call = (functionKey: string, payload: object, accountId: string) => handler({ call: { functionKey, payload }, context: { extension: { issue: { key: 'PG-1' } } } } as any, { principal: { accountId } } as any) as Promise<any>;
const decl = (person: string) => ({ id: `d-${person}`, person, counterparty: 'Acme', otherNames: [] as string[], kind: 'ownership' as const, share: 40, since: '2026-01-01' });
const file = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const item = (approvers: string[]) => { world.props.set('PG-1:stepout.counterparty', 'Acme'); world.props.set('PG-1:stepout.approvers', approvers); };

beforeEach(async () => {
  mem.clear();
  Object.assign(world, { props: new Map(), writes: [], vendorField: '', fieldApprovers: [], pushed: [] });
  await setKeepers(['keeper']);
  await saveDecls('dana', [decl('dana')]);
});

describe('who stepped out cannot put themselves back', () => {
  it('"Add me" is refused', async () => {
    await setDeputy('dana', ['omar']);
    item(['dana']);
    await handOver('PG-1', 'dana');
    await expect(call('setIssueData', { addMe: true }, 'dana')).rejects.toThrow('You stepped out of this decision');
    expect(world.props.get('PG-1:stepout.approvers')).toEqual(['omar']);
  });
});

describe('only fields that hold several people are offered', () => {
  it('a single person field is left out', async () => {
    expect((await call('fields', {}, 'keeper')).people.map((f: any) => f.name)).toEqual(['Approvers']);
  });
});

describe('a vendor that comes from a field is changed in that field', () => {
  beforeEach(async () => { await saveSettings({ ...DEFAULT_SETTINGS, counterpartyFieldId: 'customfield_2' }); world.vendorField = 'Acme'; world.props.set('PG-1:stepout.approvers', ['dana']); });
  it('the panel does not pretend to change it', async () => {
    await expect(call('setIssueData', { counterparty: 'Other Ltd' }, 'keeper')).rejects.toThrow('The vendor comes from a field on this work item');
    expect(file('static/ui/src/Panel.tsx')).toContain("v.counterpartySource === 'field'");
  });
  it('a change of the field in Jira lets the people kept out back in', async () => {
    world.props.set('PG-1:stepout.excluded', ['omar']);
    await onIssueChanged({ issue: { key: 'PG-1' }, changelog: { items: [{ field: 'Vendor', fieldId: 'customfield_2' }] } });
    expect(world.pushed.map((p) => p.body)).toEqual([{ key: 'PG-1', vendorChanged: true }]);
    await warnConsumer({ body: world.pushed[0].body });
    expect(world.props.has('PG-1:stepout.excluded')).toBe(false);
  });
});

describe('the panel always says something', () => {
  it('the screen fills an empty line with words that tell nothing about anyone', async () => {
    expect(file('static/ui/src/Panel.tsx')).toContain("{v.line || 'No hand over has been made on this work item.'}");
    item(['dana', 'rosa']);
    const a = await panelFor('PG-1', 'omar');
    await saveDecls('dana', []);
    expect(await panelFor('PG-1', 'omar')).toEqual(a);
  });
});

describe('the optional hard block', () => {
  beforeEach(() => item(['dana', 'rosa']));
  it('is off unless the keeper turns it on', async () => {
    await warnConsumer({ body: { key: 'PG-1' } });
    expect(world.props.has('PG-1:stepout.excluded')).toBe(false);
  });
  it('keeps a conflicted approver from deciding before anyone clicks', async () => {
    const saved = await call('saveSettings', { settings: { autoExclude: true } }, 'keeper');
    expect(saved.settings.autoExclude).toBe(true);
    await warnConsumer({ body: { key: 'PG-1' } });
    expect(world.props.get('PG-1:stepout.excluded')).toEqual(['dana']);
    // The block hands over too, and the person kept out reads why.
    expect(world.props.get('PG-1:stepout.approvers')).toEqual(['rosa']);
    const mine = await panelFor('PG-1', 'dana');
    expect(mine.line).toBe('You are kept out of this decision. You declared a 40% share in Acme on 1 Jan 2026. rosa decides instead.');
    expect(mine.canHandOver).toBe(false);
  });
});

describe('the log of hand overs', () => {
  beforeEach(async () => { await setDeputy('dana', ['omar']); item(['dana']); });
  it('is for the keeper, with who left, who came and how', async () => {
    await handOver('PG-1', 'dana');
    await call('confirmNothing', {}, 'rosa');
    await expect(call('log', {}, 'rosa')).rejects.toThrow('Only the keeper');
    const l = await call('log', {}, 'keeper');
    expect(l.handOvers).toEqual([{ at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}/), key: 'PG-1', how: 'by the person', out: ['dana'], in: ['omar'] }]);
    expect(l.answers.map((a: any) => [a.name, a.nothingNew])).toEqual([['rosa', true]]);
    expect(l.csv.split('\n')[0]).toBe('kind,date,work item,how,stepped out,came in,person');
    expect(l.csv).toContain(',PG-1,by the person,dana,omar');
  });
  it('a closed account leaves no id in it', async () => {
    await handOver('PG-1', 'dana');
    expect((await heldAccounts()).map((h) => h.id)).toContain('omar');
    await eraseAccount('omar');
    expect(JSON.stringify([...mem.entries()].filter(([k]) => k.startsWith('log:')))).not.toContain('omar');
    expect((await heldAccounts()).map((h) => h.id)).not.toContain('omar');
  });
  it('is a tab of its own', () => expect(file('static/ui/src/Page.tsx')).toContain("['log', 'Log']"));
});

describe('the screens', () => {
  const page = () => file('static/ui/src/Page.tsx');
  const panel = () => file('static/ui/src/Panel.tsx');
  it('offer others "Add me", not "Change vendor or approvers"', () => {
    expect(panel()).toContain("{v.viewerIsKeeper && <button className=\"quiet\" onClick={() => setEditing(true)}>Change vendor or approvers</button>}");
    expect(panel()).toContain('Add me as an approver');
  });
  it('hide product names in a warning, and open the assistant', () => {
    expect(panel()).toContain('scrub(v.warning, !!v.presentation)');
    expect(panel()).toContain("rovo.open({ type: 'forge', agentKey: 'step-out-agent'");
  });
  it('read the settings again after the sample is removed, and confirm each change of your own', () => {
    expect(page()).toMatch(/invoke\('removeSample'\); setNote\(o\.message\); setInit\(/);
    for (const words of ["'Saved.'", "'Ended.'", "setMsg('Your answer is recorded.')"]) expect(page()).toContain(words);
  });
  it('work on an entry from its own row', () => {
    expect(page()).not.toContain('Work on one entry');
    expect(page()).toContain('>Change</button>');
  });
});
