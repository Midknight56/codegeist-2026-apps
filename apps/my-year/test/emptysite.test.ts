// An empty site (BUILD.md): My Year offers "Create a starter project": a Jira project from Jira's own template, three work items
// assigned to the person and moved to Done, so "Count my own work" has something to count. "Remove the starter project" removes it, and only it.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const mem = new Map<string, unknown>();
vi.mock('@forge/kvs', () => ({ kvs: { get: async (k: string) => mem.get(k), set: async (k: string, v: unknown) => void mem.set(k, v), delete: async (k: string) => void mem.delete(k) } }));
vi.mock('../src/read', () => ({ readLedger: vi.fn() }));

type Call = { method: string; path: string; body?: any; actor: string };
const calls: Call[] = [];
let admin = true;
let taken = new Set<string>();
let names = new Set<string>();
let description = '';
/** The work items in the made project, the ones Jira refuses to delete, and a search that fails. */
let held = new Set<string>();
let refused = new Map<string, number>();
let searchFails = false;
let roleAnswer = 200;
const ok = (status: number, body: unknown = {}) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  return {
    ...real,
    jira: async (path: unknown, init?: any) => {
      const p = String((path as any).value_ ?? path);
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(init.body) : undefined;
      calls.push({ method, path: p, body, actor: real.currentActor() });
      if (p.endsWith('/permissions/check')) return ok(200, { projectPermissions: [], globalPermissions: admin && body.accountId === 'me-1' ? ['ADMINISTER'] : [] });
      // As on a real site: the person's own permissions are read with read:jira-work; "who am I" needs a scope the app never asked for.
      if (p.includes('/mypermissions')) return real.currentActor() === 'app' ? ok(401) : ok(200, { permissions: {} });
      if (p.endsWith('/myself')) return ok(401);
      if (method === 'GET' && /\/project\/[A-Z0-9]+$/.test(p)) {
        const k = p.split('/').pop()!;
        return taken.has(k) ? ok(200, { key: k, description }) : ok(404);
      }
      if (method === 'POST' && p.endsWith('/project') && names.has(body.name)) return ok(400, { errors: { projectName: 'A project with that name already exists.' } });
      if (method === 'POST' && p.endsWith('/project')) { taken.add(body.key); description = body.description; return ok(201, { key: body.key, id: 10002 }); }
      if (method === 'GET' && p.includes('/project/') && p.includes('issueTypes')) return ok(200, { issueTypes: [{ id: '10001', name: 'Task', subtask: false }] });
      if (method === 'POST' && p.endsWith('/issue')) {
        const made = `${body.fields.project.key}-${calls.filter((c) => c.method === 'POST' && c.path.endsWith('/issue')).length}`;
        held.add(made);
        return ok(201, { key: made });
      }
      // what Jira really answers for these projects (8 Dec 2026): no role carries the `admin` mark, and the admin one is not first
      if (method === 'GET' && p.endsWith('/roledetails')) return ok(200, [{ id: 10019, name: 'Member', admin: false }, { id: 10003, name: 'atlassian-addons-project-access', admin: false }, { id: 10002, name: 'Administrators', admin: false }]);
      if (method === 'POST' && /\/project\/[A-Z0-9]+\/role\/\d+$/.test(p)) return ok(roleAnswer);
      if (method === 'POST' && p.endsWith('/search/jql')) return searchFails ? ok(500) : ok(200, { issues: [...held].slice(0, body.maxResults).map((k) => ({ key: k })) });
      const gone = method === 'DELETE' ? /\/issue\/([A-Z0-9]+-\d+)/.exec(p) : null;
      if (gone) {
        if (refused.has(gone[1])) return ok(refused.get(gone[1])!);
        held.delete(gone[1]);
        return ok(204);
      }
      if (method === 'GET' && p.endsWith('/transitions')) return ok(200, { transitions: [{ id: '11', to: { statusCategory: { key: 'indeterminate' } } }, { id: '21', to: { statusCategory: { key: 'done' } } }] });
      if (method === 'POST' && p.endsWith('/transitions')) return ok(204);
      if (method === 'DELETE' && p.includes('/project/')) { taken.delete(p.split('?')[0].split('/').pop()!); return ok(204); }
      return ok(404);
    },
  };
});

import { handler } from '../src/resolvers';
import { SAMPLE_PROJECT_MARK, SAMPLE_TEMPLATE } from '../src/sampleproject';
import { copy } from '../static/ui/src/copy';

const call = (functionKey: string, payload: object = {}) => handler({ call: { functionKey, payload }, context: {} } as any, { principal: { accountId: 'me-1' } } as any);
const posts = (suffix: string) => calls.filter((c) => c.method === 'POST' && c.path.endsWith(suffix));

beforeEach(() => { mem.clear(); calls.length = 0; admin = true; taken = new Set(); names = new Set(); description = ''; held = new Set(); refused = new Map(); searchFails = false; roleAnswer = 200; });

describe('Create a starter project', () => {
  it('uses Jira\'s own business template, the key MYS, the mark, and puts the person as the lead', async () => {
    await call('makeSampleProject');
    const b = posts('/project')[0].body;
    expect(b).toMatchObject({ key: 'MYS', projectTypeKey: 'business', projectTemplateKey: 'com.atlassian.jira-core-project-templates:jira-core-simplified-project-management', leadAccountId: 'me-1' });
    expect(SAMPLE_TEMPLATE).toBe(b.projectTemplateKey);
    expect(b.description).toContain(SAMPLE_PROJECT_MARK);
  });
  it('makes three work items, assigned to the person, and moves each to Done', async () => {
    const out: any = await call('makeSampleProject');
    const issues = posts('/issue');
    expect(issues.length).toBe(3);
    for (const i of issues) expect(i.body.fields.assignee).toEqual({ accountId: 'me-1' });
    expect(posts('/transitions').map((t) => t.body.transition.id)).toEqual(['21', '21', '21']);
    // Moved by the person, or Jira says the app finished them and the person's count is zero.
    expect(posts('/transitions').map((t) => t.actor)).toEqual(['user', 'user', 'user']);
    expect(posts('/project')[0].actor).toBe('app');
    expect(out.items).toBe(3);
  });
  it('is for a site admin only, checked on the server', async () => {
    admin = false;
    await expect(call('makeSampleProject')).rejects.toThrow('Only a site admin can make a starter project');
    expect(posts('/project').length).toBe(0);
  });
  it('takes the next free key, and records the project in the ledger', async () => {
    taken = new Set(['MYS']);
    await call('makeSampleProject');
    expect(posts('/project')[0].body.key).toBe('MYS2');
    expect(mem.get('sample:project')).toMatchObject({ key: 'MYS2' });
  });
});

describe('Remove the starter project removes it, and only it', () => {
  it('deletes the ledger project while its mark is there', async () => {
    await call('makeSampleProject');
    const out: any = await call('removeSampleProject');
    expect(calls.some((c) => c.method === 'DELETE' && c.path.includes('/project/MYS'))).toBe(true);
    expect(mem.get('sample:project')).toBeUndefined();
    expect(out.message).toMatch(/Removed the starter project MYS/);
  });
  it('leaves a project alone when its mark is gone', async () => {
    await call('makeSampleProject');
    description = 'Our real project now';
    await call('removeSampleProject');
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
  });
  it('does nothing with no ledger entry, and for a person who is not an admin', async () => {
    await call('removeSampleProject');
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await call('makeSampleProject');
    admin = false;
    await expect(call('removeSampleProject')).rejects.toThrow('Only a site admin');
  });
});

const dropped = (what: 'project' | 'issue') => calls.filter((c) => c.method === 'DELETE' && c.path.includes(`/${what}/`)).map((c) => c.path.split('?')[0].split('/').pop());

describe('Remove the sample never takes a work item a person added', () => {
  it('removes only the work items the loader made, keeps the project and says so', async () => {
    await call('makeSampleProject');
    held.add('MYS-99');
    const out: any = await call('removeSampleProject');
    expect(dropped('project')).toEqual([]);
    expect(dropped('issue')).toEqual(['MYS-1', 'MYS-2', 'MYS-3']);
    expect([...held]).toEqual(['MYS-99']);
    // a subtask a person hung under one of these is theirs: Jira is never told to take subtasks along
    expect(calls.filter((c) => c.method === 'DELETE' && c.path.includes('deleteSubtasks=true'))).toEqual([]);
    expect(out.message).toContain('Removed 3 work items the starter made. The project MYS stays, because it holds work items a person added.');
  });
  it('removes the project later, when the person has taken their own work items out', async () => {
    await call('makeSampleProject');
    held.add('MYS-99');
    await call('removeSampleProject');
    held.delete('MYS-99');
    const out: any = await call('removeSampleProject');
    expect(dropped('project')).toEqual(['MYS']);
    expect(mem.get('sample:project')).toBeUndefined();
    expect(out.message).toContain('Removed the starter project MYS.');
  });
  it('says it when Jira refuses to delete a work item the loader made, and keeps it on the list', async () => {
    await call('makeSampleProject');
    held.add('MYS-99');
    refused.set('MYS-1', 400);
    const out: any = await call('removeSampleProject');
    expect(dropped('project')).toEqual([]);
    expect(held.has('MYS-1')).toBe(true);
    expect(out.message).toContain('The app could not delete 1 work item it made. Delete it in Jira.');
    expect(mem.get('sample:project')).toMatchObject({ items: ['MYS-1'] });
  });
  it('keeps everything when the work items cannot be read', async () => {
    await call('makeSampleProject');
    searchFails = true;
    const out: any = await call('removeSampleProject');
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    expect(out.message).toContain('The project MYS stays, because its work items could not be read. Try again.');
  });
  it('keeps a project that has work items when the sample kept no list of its own (made by the version before)', async () => {
    await call('makeSampleProject');
    const { items: _items, ...old } = mem.get('sample:project') as Record<string, unknown>;
    mem.set('sample:project', old);
    const out: any = await call('removeSampleProject');
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    expect(out.message).toContain('Delete the project in Jira to remove it.');
  });
});

describe('the hint on the screen', () => {
  it('names the project the app really makes, and says what Remove keeps', async () => {
    await call('makeSampleProject');
    const text = copy(false).projectChoice!.text;
    expect(text).toContain(`named ${posts('/project')[0].body.name}`);
    expect(text).toContain('Work items you add are kept');
  });
});

describe('what the first screen says about the ledger', () => {
  it('does not say it is not kept: a copy is held for ten minutes', () => {
    for (const presentation of [false, true]) {
      expect(copy(presentation).introCount).not.toContain('not kept');
      expect(copy(presentation).introCount).toContain('A copy is kept for ten minutes');
    }
  });
});

describe('the first screen', () => {
  it('shows what Remove answered', () => {
    const tsx = readFileSync(new URL('../static/ui/src/App.tsx', import.meta.url), 'utf8');
    const first = tsx.slice(tsx.indexOf('className="firstrun"'), tsx.indexOf('className="choices"'));
    expect(first).toContain('{note && <div className="banner info"');
  });
});

describe('the person who asked can look after the starter project', () => {
  const grants = () => calls.filter((c) => c.method === 'POST' && /\/role\/\d+$/.test(c.path));
  it('gives the clicking account the project admin role, as the app, never an account from the input', async () => {
    await call('makeSampleProject', { accountId: 'someone-else' });
    expect(grants().map((g) => [g.path, g.body, g.actor])).toEqual([['/rest/api/3/project/MYS/role/10002', { user: ['me-1'] }, 'app']]);
  });
  it('still makes the sample when Jira refuses the role', async () => {
    roleAnswer = 403;
    await call('makeSampleProject');
    expect(grants().length).toBe(1);
    expect((mem.get('sample:project') as { items: string[] }).items.length).toBeGreaterThan(0);
  });
});

describe('the project name', () => {
  it('holds no word that says the data is made up', async () => {
    await call('makeSampleProject');
    expect(posts('/project')[0].body.name).toBe('My Year work');
  });
  it('is the next one when a project already has that name', async () => {
    names = new Set(['My Year work']);
    await call('makeSampleProject');
    expect(posts('/project').map((c) => c.body.name)).toEqual(['My Year work', 'My Year work 2']);
  });
});

describe('no consent screen halfway through the starter project', () => {
  it('asks as the person before anything is made, and only the moves to Done run as them after that', async () => {
    await call('makeSampleProject', { accountId: 'someone-else' });
    expect(calls.length).toBeGreaterThan(3);
    const asPerson = calls.filter((c) => c.actor !== 'app');
    expect(asPerson[0].path.includes('/mypermissions?permissions=BROWSE_PROJECTS')).toBe(true);
    expect(calls.indexOf(asPerson[0])).toBeLessThan(calls.findIndex((c) => c.method === 'POST' && c.path.endsWith('/project')));
    expect(asPerson.slice(1).every((c) => c.path.endsWith('/transitions'))).toBe(true);
    const check = calls.find((c) => c.path.endsWith('/permissions/check'))!;
    expect(check.body).toEqual({ accountId: 'me-1', globalPermissions: ['ADMINISTER'] });
    expect(posts('/project')[0].body.leadAccountId).toBe('me-1');
  });
  it('removing it runs as the app too, after the same admin check', async () => {
    await call('makeSampleProject');
    calls.length = 0;
    await call('removeSampleProject');
    expect(calls.filter((c) => c.actor !== 'app')).toEqual([]);
    expect(calls[0].path.endsWith('/permissions/check')).toBe(true);
  });
});

describe('the manifest holds the scopes this needs', () => {
  it('has write:jira-work and manage:jira-configuration', () => {
    const m = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    expect(m).toContain('- write:jira-work');
    expect(m).toContain('- manage:jira-configuration');
  });
});
