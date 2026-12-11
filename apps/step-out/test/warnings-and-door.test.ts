// The warning before a decision, the door drawing and the approvers field.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { mem, world } = vi.hoisted(() => ({
  mem: new Map<string, unknown>(),
  world: {
    props: new Map<string, unknown>(), writes: [] as { method: string; path: string; body: any }[], fieldApprovers: [] as string[], mates: [] as string[],
    searches: [] as any[], pushed: [] as any[], notified: [] as any[], projects: undefined as undefined | { key: string }[], failWrites: false,
  },
}));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
vi.mock('@forge/bridge', () => ({ invoke: async () => ({}), router: { navigate: async () => {} }, view: { getContext: async () => ({}) } }));
vi.mock('@forge/events', () => ({ Queue: class { async push(x: unknown) { world.pushed.push(x); } } }));
vi.mock('../src/graph', () => ({ TEAMS_UNREAD: 'Could not read: teams.', teamMates: async () => ({ ids: world.mates, couldNotRead: null }) }));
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
      if (path.endsWith('/notify')) { world.notified.push({ path, body, actor: real.currentActor() }); return ok({}, 204); }
      const prop = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/properties\/(.+)$/);
      if (prop) {
        const k = `${prop[1]}:${prop[2]}`;
        if (method === 'PUT') { world.props.set(k, body); return ok({}); }
        if (method === 'DELETE') { world.props.delete(k); return ok({}, 204); }
        return world.props.has(k) ? ok({ value: world.props.get(k) }) : ok({}, 404);
      }
      if (path === '/rest/api/3/field') return ok([{ id: 'customfield_1', name: 'Approvers', custom: true, schema: { type: 'array', items: 'user' } }, { id: 'customfield_9', name: 'Genehmigende', custom: true, schema: { type: 'array', items: 'user' } }]);
      if (path.includes('?fields=')) {
        const wanted = path.split('?fields=')[1];
        return ok({ fields: { summary: 'A purchase', customfield_1: world.fieldApprovers.map((accountId) => ({ accountId })), ...(wanted.includes('customfield_9') ? { customfield_9: [{ accountId: 'lena' }] } : {}) } });
      }
      if (path.startsWith('/rest/api/3/user?')) return ok({ displayName: ({ dana: 'Dana Smith', omar: 'Omar de la Cruz' } as Record<string, string>)[path.split('=')[1]] ?? path.split('=')[1] });
      if (path.startsWith('/rest/api/3/group/member')) return ok({ values: [{ accountId: 'ada', accountType: 'atlassian' }, { accountId: 'bot', accountType: 'app' }, { accountId: 'bo', accountType: 'atlassian' }], isLast: true });
      if (path.startsWith('/rest/api/3/project/search')) return world.projects ? ok({ values: world.projects, isLast: true }) : ok({}, 200);
      if (path === '/rest/api/3/search/jql') { world.searches.push(body); return ok({ issues: [{ key: 'DESK-1', fields: {} }] }); }
      if (path.includes('/approval')) return ok({ values: [{ id: '1', finalDecision: 'approved', completedDate: { iso8601: new Date().toISOString() }, approvers: [{ approver: { accountId: 'dana' }, approverDecision: 'approved' }] }] });
      if (world.failWrites && method !== 'GET' && /\/issue\/PG-1(\/comment)?$/.test(path)) return ok({}, 400);
      return ok({});
    },
  };
});

import { handOver, panelFor } from '../src/panel';
import { handler } from '../src/resolvers';
import { lookBackLive } from '../src/lookback';
import { onIssueChanged, warnConsumer } from '../src/warn';
import { roundStatusAction } from '../src/actions';
import { declsFor, getKeepers, heldAccounts, eraseAccount, saveDecls, saveSettings, setDeputy, setKeepers, DEFAULT_SETTINGS } from '../src/store';

const call = (functionKey: string, payload: object, accountId: string) => handler({ call: { functionKey, payload }, context: { extension: { issue: { key: 'PG-1' } } } } as any, { principal: { accountId } } as any) as Promise<any>;
const decl = (person: string, firm = 'Acme') => ({ id: `d-${person}-${firm}`, person, counterparty: firm, otherNames: [] as string[], kind: 'ownership' as const, share: 40, since: '2026-01-01' });
const file = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const item = (approvers: string[]) => { world.props.set('PG-1:stepout.counterparty', 'Acme'); world.props.set('PG-1:stepout.approvers', approvers); };

beforeEach(async () => {
  mem.clear();
  Object.assign(world, { props: new Map(), writes: [], fieldApprovers: [], mates: [], searches: [], pushed: [], notified: [], projects: undefined, failWrites: false });
  await setKeepers(['keeper']);
});

describe('the door is told who leaves and who comes, whatever the names', () => {
  beforeEach(async () => { await saveDecls('dana', [decl('dana')]); await setDeputy('dana', ['omar']); item(['dana']); });
  it('two word names', async () => {
    const v = await panelFor('PG-1', 'keeper');
    expect([v.leaving, v.incoming]).toEqual(['Dana Smith', 'Omar de la Cruz']);
    expect((await panelFor('PG-1', 'dana')).leaving).toBe('You');
    expect(file('static/ui/src/Panel.tsx')).not.toContain('([A-Z][^ ]*)');
  });
  it('after the keeper hands over, a bystander sees who came in', async () => {
    await handOver('PG-1', 'keeper');
    const v = await panelFor('PG-1', 'rosa');
    expect([v.leaving, v.incoming]).toEqual(['An approver', 'Omar de la Cruz']);
  });
  it('after a person hands over, nobody is named', async () => {
    await handOver('PG-1', 'dana');
    const v = await panelFor('PG-1', 'rosa');
    expect([v.leaving, v.incoming]).toEqual(['An approver', undefined]);
  });
});

describe('a hand over with nobody to take it', () => {
  beforeEach(async () => { await saveDecls('dana', [decl('dana')]); item(['dana']); await saveSettings({ ...DEFAULT_SETTINGS, rules: { ...DEFAULT_SETTINGS.rules, keeperIsDeputy: false } }); });
  it('never leaves the work item with no approvers; the person is kept out and not asked again', async () => {
    await handOver('PG-1', 'dana');
    expect(world.props.get('PG-1:stepout.approvers')).toEqual(['dana']);
    expect(world.props.get('PG-1:stepout.excluded')).toEqual(['dana']);
    const mine = await panelFor('PG-1', 'dana');
    expect([mine.canHandOver, mine.line]).toEqual([false, 'Handed over. The person who decides is set by the register keeper.']);
    expect((await panelFor('PG-1', 'keeper')).valid).toBe(false);
  });
  it('tells the keeper privately, the same way whether somebody was found or not', async () => {
    await handOver('PG-1', 'dana');
    expect(world.notified.map((n) => n.body.to.users)).toEqual([[{ accountId: 'keeper' }]]);
    world.notified.length = 0;
    world.props.delete('PG-1:stepout.excluded');
    await setDeputy('dana', ['omar']);
    await handOver('PG-1', 'dana');
    expect(world.notified.map((n) => n.body.to.users)).toEqual([[{ accountId: 'keeper' }]]);
  });
  it('says so when Jira refuses the note or the field', async () => {
    await setDeputy('dana', ['omar']);
    world.failWrites = true;
    const v = await handOver('PG-1', 'dana');
    expect(v.warning).toBe('Handed over, but Jira did not accept the note on the work item.');
  });
});

describe('an approver is warned before they decide', () => {
  beforeEach(async () => { await saveDecls('dana', [decl('dana')]); await saveSettings({ ...DEFAULT_SETTINGS, counterpartyFieldId: 'customfield_2' }); item(['dana', 'rosa']); });
  it('by a private message to them only, with no reason and no vendor in it', async () => {
    await warnConsumer({ body: { key: 'PG-1' } });
    expect(world.notified.length).toBe(1);
    expect(world.notified[0].body.to).toEqual({ users: [{ accountId: 'dana' }] });
    expect(JSON.stringify(world.notified[0].body)).not.toMatch(/Acme|40|ownership|declar/i);
    expect(world.writes.filter((w) => w.method !== 'POST' || !w.path.endsWith('/notify'))).toEqual([]);
  });
  it('when the approvers or the vendor field change in Jira, and not on other changes', async () => {
    await onIssueChanged({ issue: { key: 'PG-1' }, changelog: { items: [{ field: 'summary', fieldId: 'summary' }] } });
    expect(world.pushed).toEqual([]);
    await onIssueChanged({ issue: { key: 'PG-1' }, changelog: { items: [{ field: 'Approvers', fieldId: 'customfield_1' }] } });
    await onIssueChanged({ issue: { key: 'PG-1' }, changelog: { items: [{ field: 'Vendor', fieldId: 'customfield_2' }] } });
    expect(world.pushed.map((p) => p.body)).toEqual([{ key: 'PG-1' }, { key: 'PG-1', vendorChanged: true }]);
  });
  it('when the panel changes them, queued so the person at the screen learns nothing from the wait', async () => {
    await call('setIssueData', { addMe: true }, 'omar');
    expect(world.pushed.map((p) => p.body)).toEqual([{ key: 'PG-1' }]);
    expect(world.notified).toEqual([]);
  });
  it('is wired in the manifest', () => {
    const m = file('manifest.yml');
    expect(m).toContain('- avi:jira:updated:issue');
    expect(m).toContain('queue: stepout-warn');
  });
});

describe('the approvers field can be picked, for sites in another language', () => {
  it('reads and writes the picked field', async () => {
    await saveSettings({ ...DEFAULT_SETTINGS, approversFieldId: 'customfield_9' } as any);
    world.props.set('PG-1:stepout.counterparty', 'Acme');
    expect((await panelFor('PG-1', 'keeper')).approvers).toEqual(['lena']);
  });
  it('and the settings keep it', async () => {
    const r = await call('saveSettings', { settings: { approversFieldId: 'customfield_9' } }, 'keeper');
    expect(r.settings.approversFieldId).toBe('customfield_9');
  });
});

describe('the keeper names approvers from the panel', () => {
  it('gets their ids, and nobody else does', async () => {
    item(['dana']);
    expect((await panelFor('PG-1', 'keeper')).approverIds).toEqual(['dana']);
    expect((await panelFor('PG-1', 'dana')).approverIds).toBeUndefined();
    const panel = file('static/ui/src/Panel.tsx');
    expect(panel).toContain('Add an approver');
  });
});

describe('the yearly round has a list of people to ask', () => {
  it('one person or a whole group, so the silent ones show', async () => {
    await call('addToRound', { accountId: 'lena' }, 'keeper');
    await call('addToRound', { groupId: 'g-1' }, 'keeper');
    const r = await call('register', {}, 'keeper');
    expect(r.round.filter((x: any) => !x.answer).map((x: any) => x.person).sort()).toEqual(['ada', 'bo', 'keeper', 'lena']);
    await call('removeFromRound', { accountId: 'lena' }, 'keeper');
    expect((await call('register', {}, 'keeper')).round.map((x: any) => x.person)).not.toContain('lena');
  });
  it('is for the keeper only, and is erased with the account', async () => {
    await expect(call('addToRound', { accountId: 'lena' }, 'snoop')).rejects.toThrow('Only the keeper');
    await call('addToRound', { accountId: 'lena' }, 'keeper');
    expect((await heldAccounts()).map((h) => h.id)).toContain('lena');
    await eraseAccount('lena');
    expect((await heldAccounts()).map((h) => h.id)).not.toContain('lena');
  });
  it('the agent can tell the keeper who has not answered, and nobody else', async () => {
    await call('addToRound', { accountId: 'lena' }, 'keeper');
    await call('confirmNothing', {}, 'keeper');
    const mine = JSON.parse(await roundStatusAction({}, { principal: { accountId: 'keeper' } }));
    expect((mine.data ?? mine).notAnswered).toEqual(['lena']);
    expect(await roundStatusAction({}, { principal: { accountId: 'lena' } })).toMatch(/Only the keeper/);
    expect(file('manifest.yml')).toContain('- key: round-status');
    expect(file('skills/run-the-yearly-round/SKILL.md')).toContain('round-status');
  });
});

describe('what the keeper adds, the keeper can take away', () => {
  it('a keeper, but not the last one', async () => {
    await call('claimKeeper', { accountId: 'omar' }, 'keeper');
    await call('removeKeeper', { accountId: 'omar' }, 'keeper');
    expect(await getKeepers()).toEqual(['keeper']);
    await expect(call('removeKeeper', { accountId: 'keeper' }, 'keeper')).rejects.toThrow('The last keeper cannot be removed');
  });
  it('an accepted pair of names, and one other name on one entry', async () => {
    await saveDecls('dana', [decl('dana', 'Harbour Group')]);
    mem.set('samename', [{ a: 'Harbour', b: 'Harbour Group', by: 'keeper', at: 'x' }]);
    await call('acceptSameName', { index: 0 }, 'keeper');
    expect((await call('register', {}, 'keeper')).aliases).toEqual([['Harbour', 'Harbour Group']]);
    await call('removeAlias', { a: 'Harbour', b: 'Harbour Group' }, 'keeper');
    expect((await declsFor('dana'))[0].otherNames).toEqual([]);
    await call('addOtherName', { person: 'dana', id: 'd-dana-Harbour Group', name: 'HG' }, 'keeper');
    await call('removeOtherName', { person: 'dana', id: 'd-dana-Harbour Group', name: 'HG' }, 'keeper');
    expect((await declsFor('dana'))[0].otherNames).toEqual([]);
  });
});

describe('the look back reads service projects only', () => {
  it('asks Jira for them, and counts approvals that name no vendor', async () => {
    world.projects = [{ key: 'DESK' }, { key: 'HR' }];
    const r = await lookBackLive();
    expect(world.searches[0].jql).toMatch(/^project in \("DESK", "HR"\) AND updated >= /);
    expect(r.noVendor).toBe(1);
  });
  it('with no service project, reads nothing', async () => {
    world.projects = [];
    const r = await lookBackLive();
    expect(world.searches).toEqual([]);
    expect(r.read).toBe(0);
  });
});

describe('the screens', () => {
  const page = () => file('static/ui/src/Page.tsx');
  it('open on the register once it is in use', () => {
    expect(page()).toContain("if (!chosen && (i.keeperSet || i.myCount > 0)) setMode('live');");
  });
  it('can remove keepers, names and one deputy, and add people to the round', () => {
    for (const words of ['Remove this keeper', 'Names accepted as one firm', 'Add a person to the round', 'Add a group', 'Deputy for']) expect(page()).toContain(words);
  });
  it('report a failure instead of doing nothing', () => {
    for (const fn of ['removeSample', 'confirmNothing', 'rejectSameName', 'deleteMyDeclarations', 'findPeople']) {
      expect(page(), fn).toMatch(new RegExp(`try \\{[^\\n]*invoke\\('${fn}'`));
    }
  });
});
