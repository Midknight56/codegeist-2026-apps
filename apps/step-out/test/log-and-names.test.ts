// The audit file, reading names together and changing a declaration.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const { mem, world } = vi.hoisted(() => ({
  mem: new Map<string, unknown>(),
  world: { props: new Map<string, unknown>(), writes: [] as { method: string; path: string; body: any }[], fieldApprovers: [] as string[], refuseField: false, reads: [] as string[], members: 0, serviceProjects: 1 },
}));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
vi.mock('@forge/bridge', () => ({ invoke: async () => ({}), router: { navigate: async () => {} }, view: { getContext: async () => ({}) }, rovo: { isEnabled: async () => true, open: async () => {} } }));
vi.mock('@forge/events', () => ({ Queue: class { async push() {} } }));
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
      else world.reads.push(path);
      const prop = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/properties\/(.+)$/);
      if (prop) {
        const k = `${prop[1]}:${prop[2]}`;
        if (method === 'PUT') { world.props.set(k, body); return ok({}); }
        if (method === 'DELETE') { world.props.delete(k); return ok({}, 204); }
        return world.props.has(k) ? ok({ value: world.props.get(k) }) : ok({}, 404);
      }
      if (method === 'PUT' && /^\/rest\/api\/3\/issue\/[A-Z]+-\d+$/.test(path)) return world.refuseField ? ok({}, 400) : ok({}, 204);
      if (path === '/rest/api/3/field') return ok([{ id: 'customfield_1', name: 'Approvers', custom: true, schema: { type: 'array', items: 'user' } }]);
      if (path.includes('?fields=')) return ok({ fields: { summary: 'A purchase', customfield_1: world.fieldApprovers.map((accountId) => ({ accountId })) } });
      if (path.startsWith('/rest/api/3/user/bulk?')) {
        const ids = new URLSearchParams(path.split('?')[1]).getAll('accountId');
        return ok({ values: ids.map((accountId) => ({ accountId, displayName: `Name ${accountId}` })) });
      }
      if (path.startsWith('/rest/api/3/user?')) return ok({ displayName: `Name ${path.split('=')[1]}` });
      if (path.startsWith('/rest/api/3/group/member')) {
        const at = Number(new URLSearchParams(path.split('?')[1]).get('startAt'));
        const values = Array.from({ length: Math.max(0, Math.min(50, world.members - at)) }, (_, i) => ({ accountId: `member-${at + i}`, accountType: 'atlassian', active: true }));
        return ok({ values, isLast: at + 50 >= world.members });
      }
      if (path.startsWith('/rest/api/3/project/search')) return ok({ values: Array.from({ length: world.serviceProjects }, () => ({ key: 'ITS' })), isLast: true });
      if (path === '/rest/api/3/search/jql') return ok({ issues: [] });
      return ok({});
    },
  };
});

import { handOver, panelFor, loadIssue, writeApprovers } from '../src/panel';
import { handler } from '../src/resolvers';
import { roundStatusAction, whoCanApprove, mustIStepOutAction } from '../src/actions';
import { addToRoster, getDecls, saveDecls, setDeputy, setKeepers, getSettings, DEFAULT_SETTINGS } from '../src/store';
import { Door } from '../static/ui/src/Door';

const call = (functionKey: string, payload: object, accountId: string) => handler({ call: { functionKey, payload }, context: { extension: { issue: { key: 'PG-1' } } } } as any, { principal: { accountId } } as any) as Promise<any>;
const decl = (person: string, more: object = {}) => ({ id: `d-${person}`, person, counterparty: 'Acme', otherNames: [] as string[], kind: 'ownership' as const, share: 40, since: '2026-01-01', ...more });
const file = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const doc = (f: string) => readFileSync(new URL(`../../../docs/submission/step-out/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const item = (approvers: string[]) => { world.props.set('PG-1:stepout.counterparty', 'Acme'); world.props.set('PG-1:stepout.approvers', approvers); };
const year = new Date().getUTCFullYear();

beforeEach(async () => {
  mem.clear();
  Object.assign(world, { props: new Map(), writes: [], fieldApprovers: [], refuseField: false, reads: [], members: 0, serviceProjects: 1 });
  await setKeepers(['keeper']);
  await saveDecls('dana', [decl('dana')]);
});

describe('the audit file puts a yearly answer under the person, not under "stepped out"', () => {
  it('has a column of its own', async () => {
    await call('confirmNothing', {}, 'nia');
    const lines = (await call('log', {}, 'keeper')).csv.split('\n');
    expect(lines[0]).toBe('kind,date,work item,how,stepped out,came in,person');
    const nia = lines.find((l: string) => l.includes('Name nia'))!.split(',');
    expect(nia.slice(3)).toEqual(['nothing new', '', '', 'Name nia']);
  });
});

describe('names are read together, and big groups are not cut in silence', () => {
  it('the register asks for names in one read, not one for each person', async () => {
    for (let i = 0; i < 30; i++) await saveDecls(`p${i}`, [decl(`p${i}`)]);
    world.reads = [];
    const out = await call('register', {}, 'keeper');
    expect(out.rows.find((r: any) => r.person === 'p7').name).toBe('Name p7');
    expect(world.reads.filter((p) => p.startsWith('/rest/api/3/user?'))).toHaveLength(0);
    expect(world.reads.filter((p) => p.startsWith('/rest/api/3/user/bulk?')).length).toBeLessThanOrEqual(1);
  });
  it('a group of 450 is added whole', async () => {
    world.members = 450;
    expect(await call('addToRound', { groupId: 'g1' }, 'keeper')).toEqual({ added: 450, more: false });
  });
  it('past 1000 the keeper is told', async () => {
    world.members = 1100;
    expect(await call('addToRound', { groupId: 'g1' }, 'keeper')).toEqual({ added: 1000, more: true });
    expect(file('static/ui/src/Page.tsx')).toContain('only the first 1000 members were added');
  });
  it('the agent names all 130 who have not answered, not the first 100', async () => {
    await addToRoster(Array.from({ length: 130 }, (_, i) => `r${i}`));
    const out = JSON.parse(await roundStatusAction({}, { principal: { accountId: 'keeper' } }));
    expect(out.notAnswered.length).toBe(132); // the 130, the keeper and dana
  });
});

describe('the yearly button follows a new declaration', () => {
  it('addDeclaration gives the round back', async () => {
    const out = await call('addDeclaration', { counterparty: 'Beta', kind: 'other', since: '2026-02-02' }, 'nia');
    expect(out.round).toEqual({ at: new Date().toISOString().slice(0, 10), nothingNew: false });
    expect(file('static/ui/src/Page.tsx')).toContain('setRound(out.round)');
  });
});

describe('a person can change their own declaration', () => {
  it('saves the new words and drops the keeper\'s "does not block" note', async () => {
    await saveDecls('nia', [decl('nia', { noted: { reason: 'a small old holding', by: 'keeper', at: '2026-02-02' } })]);
    await call('updateDeclaration', { id: 'd-nia', counterparty: 'Acme', kind: 'ownership', share: 55, since: '2026-01-01', note: 'bought more' }, 'nia');
    const [d] = await getDecls('nia');
    expect([d.share, d.note, d.noted]).toEqual([55, 'bought more', undefined]);
  });
  it('never another person\'s', async () => {
    await expect(call('updateDeclaration', { id: 'd-dana', counterparty: 'X', kind: 'other', since: '2026-01-01' }, 'nia')).rejects.toThrow('not found among yours');
  });
});

describe('what is saved is shown', () => {
  const page = () => file('static/ui/src/Page.tsx');
  it('the note, on both lists', () => expect(page().match(/\{d\.note\b/g)?.length).toBeGreaterThanOrEqual(2));
  it('the keeper\'s reason in plain sight, not only on hover', () => {
    expect(page()).not.toContain('title={d.noted.reason}');
    expect(page()).toContain('{d.noted.reason}');
  });
  it('the day has a visible label, which says what it means for a former employer', () => expect(page()).toContain('Date you left'));
});

describe('a look back with no service project says why', () => {
  it('on the server and on screen', async () => {
    world.serviceProjects = 0;
    expect((await call('lookBack', {}, 'keeper')).noServiceProjects).toBe(true);
    expect(file('static/ui/src/Page.tsx')).toContain('This site has no service project');
  });
});

describe("an empty Approvers field is still Jira's field", () => {
  it('a change in the panel is written to it', async () => {
    item([]);
    await call('setIssueData', { approvers: ['omar'] }, 'keeper');
    expect(world.writes.find((w) => w.path === '/rest/api/3/issue/PG-1')?.body).toEqual({ fields: { customfield_1: [{ accountId: 'omar' }] } });
  });
  it('where Jira will not take it, the app still keeps the list', async () => {
    item([]);
    world.refuseField = true;
    await call('setIssueData', { approvers: ['omar'] }, 'keeper');
    expect(world.props.get('PG-1:stepout.approvers')).toEqual(['omar']);
  });
  it('but a field that already holds people may not be refused quietly', async () => {
    world.fieldApprovers = ['dana'];
    world.refuseField = true;
    await expect(writeApprovers(await loadIssue('PG-1', await getSettings()), ['omar'])).rejects.toThrow('HTTP 400');
  });
});

describe('after their own hand over, the person is not told who came in', () => {
  beforeEach(async () => { await setDeputy('dana', ['omar']); item(['dana']); await handOver('PG-1', 'dana'); });
  it('on the panel', async () => {
    const v = await panelFor('PG-1', 'dana');
    expect(v.approvers).toEqual([]);
    expect(v.approversHidden).toBe(true);
    expect(file('static/ui/src/Panel.tsx')).toContain('v.approversHidden');
  });
  it('nor by the agent', async () => {
    const out = await whoCanApprove({ issueKey: 'PG-1' }, { principal: { accountId: 'dana' } });
    expect(out).not.toContain('Name omar');
  });
  it('the one who now decides still sees it', async () => {
    expect((await panelFor('PG-1', 'omar')).approvers).toEqual(['Name omar']);
  });
});

describe('the keeper can say two names are one firm without the assistant', () => {
  it('and the match follows', async () => {
    await call('addSameName', { a: 'Acme', b: 'Acme Trading' }, 'keeper');
    const out = JSON.parse(await mustIStepOutAction({ counterparty: 'Acme Trading' }, { principal: { accountId: 'dana' } }));
    expect(out.mustStepOut).toBe(true);
    expect(file('static/ui/src/Page.tsx')).toContain("invoke('addSameName'");
  });
  it('nobody else can', async () => {
    await expect(call('addSameName', { a: 'Acme', b: 'Acme Trading' }, 'nia')).rejects.toThrow('Only the keeper');
  });
});

describe('searches wait for the typing to stop', () => {
  it('on the panel and in the settings', () => {
    expect(file('static/ui/src/Panel.tsx')).not.toContain('onChange={(e) => find(e.target.value)}');
    expect(file('static/ui/src/Page.tsx')).not.toContain('onChange={(e) => find(e.target.value)}');
  });
});

describe('the door', () => {
  const draw = (p: object) => renderToStaticMarkup(React.createElement(Door, p as any));
  it('is shut when nobody steps out', () => {
    expect(draw({})).toContain('data-door="shut"');
    expect(draw({ out: 'Dana' })).toContain('data-door="open"');
  });
  it('shows both when two step out', async () => {
    const svg = draw({ out: 'Omar', also: 'Ines', valid: false });
    expect(svg).toContain('>Omar<');
    expect(svg).toContain('>Ines<');
    await saveDecls('ines', [decl('ines')]);
    item(['dana', 'ines']);
    expect((await panelFor('PG-1', 'keeper')).leavingAlso).toBe('Name ines');
  });
});

describe('Step Out has its own icon', () => {
  it('not the starter one', () => {
    expect(file('manifest.yml')).not.toContain('issue-panel-icon.svg');
    expect(file('manifest.yml').match(/icon: resource:ui;icon\.svg/g)).toHaveLength(2);
    expect(existsSync(new URL('../static/ui/public/icon.svg', import.meta.url))).toBe(true);
  });
});

describe('no word claims what Jira cannot do', () => {
  // Atlassian's own API lists only "assignee" and "reporter" as people an approval step may leave out.
  const words = () => [doc('devpost.md'), doc('help.md'), file('static/ui/src/copy.ts'), file('static/ui/src/Page.tsx'), file('JUDGES.md')].join('\n');
  it('no "exclude approvers" setting that follows our field', () => {
    expect(words()).not.toMatch(/"exclude approvers"|set the approval to exclude|whoever is in a chosen field|can keep a person out of an approval/i);
  });
  it('the write up says what an outside agent can really ask', () => {
    expect(doc('devpost.md')).not.toContain('can ask who can approve a vendor before it routes');
    expect(doc('devpost.md')).toMatch(/## What is next\n\n\S/);
  });
});

describe('the guide does not ask a keeper to be refused as if they were not one', () => {
  it('step 10', () => expect(file('JUDGES.md')).not.toContain('It is refused: only that person and the keeper can see it.'));
});

void DEFAULT_SETTINGS;
