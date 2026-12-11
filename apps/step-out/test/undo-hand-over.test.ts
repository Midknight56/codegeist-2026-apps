// A hand over shows what it will do before it is made, says what it did after, and the keeper can undo it.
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

import { UNDONE_NOTE, handOver, panelFor, undoHandOver } from '../src/panel';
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


describe('the keeper can undo a hand over', () => {
  beforeEach(async () => { await setDeputy('dana', ['omar']); item('PG-1', ['dana', 'rosa']); });
  it('puts the approvers back, lets everyone back in, says so on the work item and logs it', async () => {
    await handOver('PG-1', 'keeper');
    expect(world.fieldApprovers['PG-1']).toEqual(['rosa']);
    expect((await panelFor('PG-1', 'keeper')).canUndo).toBe(true);
    await undoHandOver('PG-1', 'keeper');
    expect(world.fieldApprovers['PG-1']).toEqual(['dana', 'rosa']);
    expect(world.props.has('PG-1:stepout.excluded')).toBe(false);
    expect(world.props.has('PG-1:stepout.announced')).toBe(false);
    expect(world.writes.filter((w) => w.path.endsWith('/comment')).map((w) => JSON.stringify(w.body)).join('')).toContain(UNDONE_NOTE);
    expect((await logEntries('2000-01-01')).map((e) => e.how).sort()).toEqual(['by the keeper', 'undone by the keeper']);
    expect((await panelFor('PG-1', 'keeper')).canUndo).toBeUndefined();
  });
  it('also undoes a hand over the person made, for the keeper', async () => {
    await handOver('PG-1', 'dana');
    expect(world.fieldApprovers['PG-1']).not.toContain('dana');
    await undoHandOver('PG-1', 'keeper');
    expect(world.fieldApprovers['PG-1']).toEqual(['dana', 'rosa']);
  });
  it('is for the keeper only, and only when there is a hand over', async () => {
    await expect(undoHandOver('PG-1', 'keeper')).rejects.toThrow('There is no hand over to undo');
    await handOver('PG-1', 'keeper');
    await expect(undoHandOver('PG-1', 'dana')).rejects.toThrow('Only the register keeper can undo');
    await expect(undoHandOver('PG-1', 'rosa')).rejects.toThrow('Only the register keeper can undo');
    expect((await panelFor('PG-1', 'rosa')).canUndo).toBeUndefined();
  });
  it('is a resolver, and the screen shows the keeper the button', () => {
    expect(file('src/resolvers.ts')).toContain("resolver.define('undoHandOver'");
    expect(file('static/ui/src/Panel.tsx')).toContain('Undo the hand over');
  });
});

describe('a hand over asks first and says what it did', () => {
  const panel = () => file('static/ui/src/Panel.tsx');
  it('the first press only opens the list of what will happen; the second makes it', () => {
    const p = panel();
    expect(p).toContain('onClick={() => setConfirming(true)}>Hand over</button>');
    expect(p).toContain("run('handOver')");
    expect(p.indexOf('Yes, hand over')).toBeGreaterThan(p.indexOf('Before you hand over, this happens:'));
    expect(p.split("run('handOver')").length).toBe(2);
  });
  it('lists the note on the work item, who is told, and who can undo', () => {
    const p = panel();
    for (const w of ['off the approver list of this work item', 'A note is added to this work item. It says that an approver stepped out. It does not say why.', 'The register keeper is told.', 'Only the register keeper can undo it.', 'Cancel']) expect(p).toContain(w);
  });
  it('after it, shows what changed and who was told', () => {
    const p = panel();
    expect(p).toContain('data-testid="hand-over-receipt"');
    expect(p).toContain('The register keeper was told.');
  });
  it('does not tell the person who handed over who came in', () => {
    // For a person the view has no incoming name, so the list says the keeper names who decides.
    expect(panel()).toContain("'The register keeper names who decides.'");
  });
});

describe('the hand over names everyone it takes off', () => {
  beforeEach(async () => { await setDeputy('dana', ['omar']); await saveDecls('keeper', [decl('keeper')]); item('PG-1', ['dana', 'keeper']); });
  it('the keeper, conflicted too, is named first: "You" and then the other', async () => {
    const view = await panelFor('PG-1', 'keeper');
    expect(view.comesOff).toEqual(['You', 'dana']);
    await handOver('PG-1', 'keeper');
    // what was said is what was done
    expect(world.fieldApprovers['PG-1']).toEqual(['omar']);
  });
  it('a person who is not the keeper takes off only themselves, and hears only that', async () => {
    const view = await panelFor('PG-1', 'dana');
    expect(view.comesOff ?? ['You']).toEqual(['You']);
    await handOver('PG-1', 'dana');
    expect(world.fieldApprovers['PG-1']).toContain('keeper');
    expect(world.fieldApprovers['PG-1']).not.toContain('dana');
  });
  it('the confirm and Done lines are written from that list', () => {
    const panel = file('static/ui/src/Panel.tsx');
    expect(panel).toContain('const off = v.comesOff?.length ? v.comesOff : [v.leaving || ');
    expect(panel).toContain("<li>{andList(off)} {off.length > 1 || off[0] === 'You' ? 'come' : 'comes'} off the approver list of this work item.</li>");
    expect(panel).toContain("`${andList(off)} ${off.length > 1 || off[0] === 'You' ? 'were' : 'was'} taken off the approver list.`");
  });
});
