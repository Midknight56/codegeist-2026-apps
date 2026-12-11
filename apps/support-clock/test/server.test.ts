// Security tests of the server side (docs/BUILD.md "Security rules"). Forge is replaced by small fakes: a Jira that keeps
// work items with labels, a key value store, and a record of every call and whether it ran as the person or as the app.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  const s = {
    canDelete: true,
    canCreate: true,
    projectType: 'software',
    noteInternal: true,
  emptyFirstPage: false, appSees: [] as string[], components: [] as { id: string; name: string }[], theirVersions: [] as { id: string; name: string }[],
    kv: new Map<string, unknown>(),
    graph: {} as any,
    graphCalls: [] as string[],
    projects: new Map<string, { key: string; name: string }>(),
    searchLags: false,
    kvWrites: [] as string[],
    issues: new Map<string, { id: string; key: string; labels: string[]; summary: string }>(),
    nextId: 1000,
    isAdmin: true,
    isProjectAdmin: true,
    calls: [] as { who: 'user' | 'app'; method: string; path: string }[],
    fetches: [] as string[],
    refuse: [] as (number[] | 'all')[],
    refuseAlways: false,
    bulkSizes: [] as number[],
    graphQueries: [] as string[],
    defs: {} as Record<string, (req: unknown) => Promise<any>>,
    reported: [] as { accountId: string; updatedAt: string }[],
    comments: [] as { path: string; text: string }[],
    bulkProjects: [] as string[],
  };
  return s;
});

vi.mock('@forge/kvs', () => ({
  kvs: {
    get: async (k: string) => fake.kv.get(k),
    set: async (k: string, v: unknown) => { fake.kvWrites.push(k); fake.kv.set(k, structuredClone(v)); },
    delete: async (k: string) => { fake.kvWrites.push(`delete ${k}`); fake.kv.delete(k); },
    query: () => {
      let prefix = '';
      const q = {
        where: (_p: string, c: { values: string[] }) => { prefix = c.values[0]; return q; },
        limit: () => q,
        cursor: () => q,
        getMany: async () => ({ results: [...fake.kv].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value })) }),
      };
      return q;
    },
  },
  WhereConditions: { beginsWith: (v: string) => ({ condition: 'BEGINS_WITH', values: [v] }) },
}));
vi.mock('@forge/resolver', () => ({
  default: class { define(n: string, f: (r: unknown) => Promise<any>) { fake.defs[n] = f; } getDefinitions() { return fake.defs; } },
}));
vi.mock('@forge/api', async () => {
  const { savedFetch } = await import('@cg/engine-support-clock/fixtures');
  const saved = savedFetch();
  const route = (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, x, i) => a + x + (i < v.length ? encodeURIComponent(String(v[i])) : ''), '');
  const requester = (who: 'user' | 'app') => ({
    requestTeamworkGraph: async (q: string) => { fake.graphQueries.push(q); fake.graphCalls.push(who); return { ok: true, status: 200, json: async () => fake.graph }; },
    requestJira: async (path: string, init: { method?: string; body?: string }) => {
      const method = init?.method ?? 'GET';
      fake.calls.push({ who, method, path: String(path) });
      const body = init?.body ? JSON.parse(init.body) : undefined;
      const json = (o: unknown, status = 200) => ({ ok: status < 400, status, statusText: '', text: async () => JSON.stringify(o) });
      const p = String(path);
      if (method === 'GET' && p === '/rest/api/3/project/GONE') return json({ errorMessages: ['No project could be found with key GONE.'] }, 404); // as for one in the trash
      if (method === 'GET' && /^\/rest\/api\/3\/project\/[A-Z0-9_]+\/components$/.test(p) && !p.includes('/FPASS/')) return json(fake.components);
      if (method === 'GET' && /^\/rest\/api\/3\/project\/[A-Z0-9_]+\/versions$/.test(p)) return json(fake.theirVersions); // real Jira answers a list, empty when there is none
      if (p === '/rest/api/3/search/jql' && /^project = "[A-Z0-9_]+"( AND id not in \([^)]*\))?$/.test(String(body.jql))) {
        const out = new Set((/not in \(([^)]*)\)/.exec(String(body.jql))?.[1] ?? '').split(',').map((x) => x.trim()));
        // Jira's search may answer with an empty page and the rest behind a token; the app may see what the person cannot
        if (fake.emptyFirstPage && !body.nextPageToken) return json({ issues: [], nextPageToken: 'more', isLast: false });
        const all = [...fake.issues.values()].filter((x) => !out.has(x.id) && (who === 'app' || !fake.appSees.includes(x.id)));
        return json({ issues: all.map((x) => ({ id: x.id, fields: { summary: x.summary, labels: x.labels } })), isLast: true });
      }
      if (p.includes('permissions=DELETE_ISSUES')) return json({ permissions: { DELETE_ISSUES: { havePermission: fake.canDelete } } });
      if (p === '/rest/api/3/search/jql' && /^project = "[A-Z0-9_]+"( AND id not in \([^)]*\))?$/.test(String(body.jql))) {
        const not = new Set((/not in \(([^)]*)\)/.exec(String(body.jql))?.[1] ?? '').split(',').map((x) => x.trim()));
        return json({ issues: [...fake.issues.values()].filter((x) => !not.has(x.id)).map((x) => ({ id: x.id, fields: { summary: x.summary, labels: x.labels } })) });
      }
      if (method === 'GET' && /^\/rest\/api\/3\/issue\/\d+\?fields=project,labels$/.test(p)) {
        const x = fake.issues.get(p.split('/').pop()!.split('?')[0]);
        return x ? json({ fields: { project: { key: 'SCDEMO' }, labels: x.labels } }) : json({}, 404);
      }
      if (!fake.canDelete && who === 'user' && method === 'DELETE' && /^\/rest\/api\/3\/issue\/\d+/.test(p)) return json({ errorMessages: ['You do not have permission to delete issues in this project.'] }, 403);
      if (p === '/rest/api/3/project' && method === 'POST') { fake.projects.set(body.key, { key: body.key, name: body.name }); return json({ id: '555', key: body.key }, 201); }
      if (p.startsWith('/rest/api/3/project/SCDEMO')) {
        if (method === 'DELETE') { fake.projects.delete('SCDEMO'); return json({}, 204); }
        return fake.projects.has('SCDEMO') ? json({ id: '555', key: 'SCDEMO', issueTypes: [{ id: '10', name: 'Task', subtask: false }] }) : json({}, 404);
      }
      if (p.startsWith('/rest/api/3/project/FPASS') && method === 'GET') return json({ id: '1', lead: { displayName: 'Priya Raman' }, issueTypes: [{ id: '10', name: 'Task', subtask: false }] });
      if (p === '/rest/api/3/search/jql' && /statusCategory = Done/.test(String(body.jql))) return json({ issues: [...fake.issues.values()].filter((x) => x.labels.includes('done-in-test') && String(body.jql).includes(x.key)).map((x) => ({ key: x.key })) });
      if (p === '/rest/api/3/search/jql' && /labels is EMPTY OR labels != /.test(String(body.jql))) return json({ issues: [...fake.issues.values()].filter((x) => !x.labels.includes('cg-sample')) });
      if (p.includes('permissions=CREATE_ISSUES')) return json({ permissions: { CREATE_ISSUES: { havePermission: fake.canCreate } } });
      if (method === 'GET' && /^\/rest\/api\/3\/issue\/[A-Z]+-\d+\?fields=project$/.test(p)) return json({ fields: { project: { projectTypeKey: fake.projectType } } });
      if (method === 'DELETE' && /\/comment\/\d+$/.test(p)) return json({}, 200);
      if (p.startsWith('/rest/api/3/mypermissions')) {
        const proj = p.includes('projectKey=');
        return json({ permissions: proj ? { ADMINISTER_PROJECTS: { havePermission: fake.isProjectAdmin } } : { ADMINISTER: { havePermission: fake.isAdmin } } });
      }
      if (method === 'GET' && /^\/rest\/api\/3\/issue\/[A-Z]+-\d+\?fields=summary$/.test(p)) return json({ id: '4242', fields: {} });
      if (p === '/rest/api/3/myself') return json({ accountId: 'acc-dana', displayName: 'Dana Okafor' });
      if (p.startsWith('/rest/api/3/project/search')) return json({ values: [{ key: 'FPASS', name: 'First Pass Demo', style: 'next-gen' }] });
      if (p.startsWith('/rest/api/3/project/')) return json({ id: '1', issueTypes: [{ id: '10', name: 'Task', subtask: false }] });
      if (method === 'POST' && p.endsWith('/comment')) { fake.comments.push({ path: p, text: JSON.stringify(body) }); return json({ id: '1', jsdPublic: !(body.properties && fake.noteInternal) }, 201); }
      if (p === '/rest/api/3/issue/bulk') {
        fake.bulkProjects.push(String((body.issueUpdates[0] as any).fields.project?.key));
        const updates = body.issueUpdates as { fields: { summary: string; labels: string[] } }[];
        fake.bulkSizes.push(updates.length);
        const refusal = fake.refuseAlways ? 'all' : fake.refuse.shift();
        const no = new Set(refusal === 'all' ? updates.map((_, i) => i) : (refusal ?? []));
        const made = updates.flatMap((u, i) => {
          if (no.has(i)) return [];
          const id = String(fake.nextId++);
          fake.issues.set(id, { id, key: `FPASS-${id}`, labels: u.fields.labels, summary: u.fields.summary });
          return [{ id, key: `FPASS-${id}` }];
        });
        // the shape Jira answers with: 400 when nothing was made, and one entry per refused item
        const errors = [...no].map((i) => ({ status: 400, failedElementNumber: i, elementErrors: { errorMessages: [], errors: { fixVersions: "Version with name '8.1.0' is not found" } } }));
        return json({ issues: made, errors }, made.length ? 201 : 400);
      }
      if (method === 'GET' && /^\/rest\/api\/3\/issue\/[^/]+\?fields=labels$/.test(p)) {
        const x = fake.issues.get(p.split('/').pop()!.split('?')[0]);
        return x ? json({ fields: { labels: x.labels } }) : json({}, 404);
      }
      if (p === '/rest/api/3/search/jql' && fake.searchLags) return json({ issues: [] });
      if (p === '/rest/api/3/search/jql') {
        const ids = [...String(body.jql).matchAll(/id in \(([^)]*)\)/g)].flatMap((m) => m[1].split(',').map((x) => x.trim()));
        const label = /labels = "([^"]+)"/.exec(String(body.jql))?.[1];
        const found = ids.map((i) => fake.issues.get(i)).filter((x): x is NonNullable<typeof x> => !!x && (!label || x.labels.includes(label)));
        return json({ issues: found.map((x) => ({ id: x.id, key: x.key })) });
      }
      if (p.startsWith('/rest/api/3/issue/') && method === 'DELETE') {
        const id = p.split('/').pop()!.split('?')[0];
        if (!fake.issues.delete(id)) return json({}, 404);
        return json({}, 204);
      }
      if (p.startsWith('/rest/api/3/user?accountId=')) return decodeURIComponent(p.split('=')[1]) === 'acc-renamed' ? json({ accountId: 'acc-renamed', displayName: 'New Name' }) : json({}, 404);
      return json({ errorMessages: [`fake jira: ${method} ${p}`] }, 400);
    },
  });
  return {
    privacy: { reportPersonalData: async (list: { accountId: string; updatedAt: string }[]) => {
      fake.reported.push(...list);
      return list.flatMap((a) => (a.accountId === 'acc-gone' ? [{ accountId: a.accountId, status: 'closed' }] : a.accountId === 'acc-renamed' ? [{ accountId: a.accountId, status: 'updated' }] : []));
    } },
    default: { asUser: () => requester('user'), asApp: () => requester('app') },
    route,
    assumeTrustedRoute: (p: string) => p,
    fetch: (u: string, i?: unknown) => { fake.fetches.push(String(u)); return (saved as any)(u, i); },
  };
});

const load = async () => (await import(process.env.SC_SERVER ?? '../server/index')) as any;
const screen = async (name: string, payload: unknown = {}) => {
  const p = payload as { name?: string; rev?: number };
  const sent = name === 'save' && p.name === 'components' && p.rev === undefined ? { ...p, rev: (fake.kv.get('sc:rev') as number | undefined) ?? 0 } : payload;
  return fake.defs[name]({ payload: sent, context: {} }) as Promise<any>;
};
const real = (id: string, label: string[] = []) => { fake.issues.set(id, { id, key: `FPASS-${id}`, labels: label, summary: `real ${id}` }); };

beforeEach(() => {
  fake.graph = { data: { atlassianUserInTeams: { edges: [] } } }; fake.graphCalls.length = 0; fake.projects.clear();
  fake.searchLags = false;
  fake.refuse.length = 0; fake.refuseAlways = false; fake.bulkSizes.length = 0; fake.graphQueries.length = 0;
  fake.kv.clear(); fake.kvWrites.length = 0; fake.issues.clear(); fake.calls.length = 0; fake.fetches.length = 0; fake.reported.length = 0; fake.comments.length = 0; fake.bulkProjects.length = 0;
  fake.isAdmin = true; fake.isProjectAdmin = true; fake.nextId = 1000;
  delete process.env.SELFCHECK_SECRET;
});

describe('rule 5: "Remove the starter data" removes only what the sample made', () => {
  it('a work item made outside the sample never enters the removal ledger', async () => {
    await load();
    const r = await screen('createWorkItems', { projectKey: 'FPASS', items: [{ componentId: 'u-1', summary: 'Real upgrade', description: 'x' }] });
    expect(r.created).toBe(1);
    expect(fake.kv.get('sc:ledger')).toBeUndefined();
    expect([...fake.issues.values()].every((i) => !i.labels.includes('cg-sample'))).toBe(true);
  });
  it('there is no client callable "markSample"', async () => {
    const m = await load();
    expect(fake.defs.markSample).toBeUndefined();
    expect(m.__test?.handlers?.markSample).toBeUndefined();
  });
  it('the sample is marked by the call that makes its work items', async () => {
    await load();
    await screen('createWorkItems', { projectKey: 'FPASS', sample: true, items: [{ componentId: 'c01', summary: 'Sample', description: 'x' }] });
    expect(fake.kv.get('sc:ledger')).toMatchObject({ items: [{ kind: 'issue' }] });
    expect(fake.kv.get('cg.sample')).toBeDefined();
  });
  it('a real work item is not deleted even when somebody marks a sample and removes it', async () => {
    await load();
    await screen('createWorkItems', { projectKey: 'FPASS', items: [{ componentId: 'u-1', summary: 'Real upgrade', description: 'x' }] });
    const realId = [...fake.issues.keys()][0];
    fake.kv.set('cg.sample', { app: 'support-clock', loadedAt: 'x' }); // what the old markSample could do
    const r = await screen('removeSample');
    expect(fake.issues.has(realId)).toBe(true);
    expect(r.ok).toBe(true);
  });
  it('a ledger that holds a work item without the sample label does not delete it', async () => {
    await load();
    real('7001');
    real('7002', ['cg-sample']);
    fake.kv.set('cg.sample', { app: 'support-clock', loadedAt: 'x' });
    fake.kv.set('sc:ledger', { app: 'support-clock', loadedAt: 'x', items: [{ kind: 'issue', id: '7001' }, { kind: 'issue', id: '7002' }] });
    await screen('removeSample');
    expect(fake.issues.has('7001')).toBe(true);
    expect(fake.issues.has('7002')).toBe(false);
  });
  it('a person\'s own components and settings stay', async () => {
    await load();
    fake.kv.set('cg.sample', { app: 'support-clock', loadedAt: 'x' });
    fake.kv.set('sc:components', [{ id: 'c01', name: 's', product: 'nodejs', version: '20', matters: 'low' }, { id: 'u-1', name: 'mine', product: 'nodejs', version: '22', matters: 'high' }]);
    fake.kv.set('sc:settings', { exceptionMaxDays: 90, projectKey: 'FPASS', sample: true, asOf: '2026-12-15' });
    fake.kv.set('sc:ledger', { app: 'support-clock', loadedAt: 'x', items: [] });
    const r = await screen('removeSample');
    expect(r.ok).toBe(true);
    expect((fake.kv.get('sc:components') as { id: string }[]).map((c) => c.id)).toEqual(['u-1']);
    expect(fake.kv.get('sc:settings')).toEqual({ exceptionMaxDays: 90, projectKey: 'FPASS' });
  });
});

describe('rule 1: the self check trigger', () => {
  const ev = (headers: Record<string, string[]> = {}, queryParameters: Record<string, string[]> = {}) => ({ headers, queryParameters });
  it('refuses without a secret: no Jira call, no write', async () => {
    const m = await load();
    process.env.SELFCHECK_SECRET = 'correct-horse';
    const r = await m.selfcheck(ev());
    expect(r.statusCode).toBe(403);
    expect(fake.calls).toHaveLength(0);
    expect(fake.kvWrites).toHaveLength(0);
  });
  it('refuses a wrong secret, and a secret that is only in the address', async () => {
    const m = await load();
    process.env.SELFCHECK_SECRET = 'correct-horse';
    expect((await m.selfcheck(ev({ 'x-selfcheck-key': ['wrong'] }))).statusCode).toBe(403);
    expect((await m.selfcheck(ev({}, { key: ['correct-horse'], secret: ['correct-horse'] }))).statusCode).toBe(403);
    expect(fake.calls).toHaveLength(0);
  });
  it('refuses everything when the server has no secret set', async () => {
    const m = await load();
    expect((await m.selfcheck(ev({ 'x-selfcheck-key': [''] }))).statusCode).toBe(403);
    expect((await m.selfcheck(ev({ 'x-selfcheck-key': ['undefined'] }))).statusCode).toBe(403);
  });
  it('with the secret in the header it runs, in its own storage namespace, and touches only what it made', async () => {
    const m = await load();
    process.env.SELFCHECK_SECRET = 'correct-horse';
    fake.kv.set('sc:components', [{ id: 'u-1', name: 'mine' }]); // a person's data
    real('7001'); // a person's work item
    const r = await m.selfcheck(ev({ 'X-Selfcheck-Key': ['correct-horse'] }));
    expect(r.statusCode).toBe(200);
    expect(r.body).toContain('PASS=true');
    expect(fake.kv.get('sc:components')).toEqual([{ id: 'u-1', name: 'mine' }]);
    expect(fake.issues.has('7001')).toBe(true);
    expect(fake.kvWrites.filter((k) => k.startsWith('sc:') || k.startsWith('cg.sample'))).toEqual([]);
  });
  it('after it ran, a screen call still runs as the person, not as the app', async () => {
    const m = await load();
    process.env.SELFCHECK_SECRET = 'correct-horse';
    await m.selfcheck(ev({ 'x-selfcheck-key': ['correct-horse'] }));
    fake.calls.length = 0;
    await screen('getProjects');
    expect(fake.calls.map((c) => c.who)).toEqual(['user']);
  });
});

describe('rule 3: admin calls check the caller on the server', () => {
  it('a person who is not a Jira administrator cannot save the settings', async () => {
    await load();
    fake.isAdmin = false;
    const r = await screen('save', { name: 'settings', value: { exceptionMaxDays: 9999 } });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('administrator');
    expect(fake.kv.get('sc:settings')).toBeUndefined();
  });
  it('but any person may move the "as of" day', async () => {
    await load();
    fake.isAdmin = false;
    expect((await screen('save', { name: 'settings', value: { asOf: '2026-12-15', started: true } })).ok).toBe(true);
    expect(fake.kv.get('sc:settings')).toEqual({ asOf: '2026-12-15', started: true });
  });
  it('an administrator can', async () => {
    await load();
    expect((await screen('save', { name: 'settings', value: { exceptionMaxDays: 90 } })).ok).toBe(true);
    expect(fake.kv.get('sc:settings')).toEqual({ exceptionMaxDays: 90 });
  });
  it('a person who is not an administrator cannot add an exception', async () => {
    await load();
    fake.isAdmin = false;
    const c = { id: 'u-1', name: 'x', product: 'nodejs', version: '20', matters: 'normal', decision: { kind: 'exception', reason: 'r', approver: 'Anyone I like', decidedAt: '2026-12-15', until: '2027-02-01' } };
    const r = await screen('save', { name: 'components', value: [c] });
    expect(r.ok).toBe(false);
    expect(fake.kv.get('sc:components')).toBeUndefined();
  });
  it('the approver of an exception is who the server says it is, not the typed text', async () => {
    await load();
    const c = { id: 'u-1', name: 'x', product: 'nodejs', version: '20', matters: 'normal', decision: { kind: 'exception', reason: 'r', approver: 'The CEO', decidedAt: '2026-12-15', until: '2027-02-01' } };
    expect((await screen('save', { name: 'components', value: [c] })).ok).toBe(true);
    const saved = fake.kv.get('sc:components') as { decision: { approver: string; approverId: string } }[];
    expect(saved[0].decision).toMatchObject({ approver: 'Dana Okafor', approverId: 'acc-dana' });
  });
  it('an exception that is saved cannot be rewritten by a client', async () => {
    await load();
    const base = { id: 'u-1', name: 'x', product: 'nodejs', version: '20', matters: 'normal' };
    await screen('save', { name: 'components', value: [{ ...base, decision: { kind: 'exception', reason: 'r', approver: 'x', decidedAt: '2026-12-15', until: '2027-02-01' } }] });
    fake.isAdmin = false;
    const r = await screen('save', { name: 'components', value: [{ ...base, decision: { kind: 'exception', reason: 'r', approver: 'Forged Name', decidedAt: '2026-12-15', until: '2027-02-01' } }] });
    expect(r.ok).toBe(true); // same exception, not a change
    expect((fake.kv.get('sc:components') as { decision: { approver: string } }[])[0].decision.approver).toBe('Dana Okafor');
  });
  it('removing the sample needs a project administrator or a Jira administrator', async () => {
    await load();
    fake.isAdmin = false;
    fake.isProjectAdmin = false;
    fake.kv.set('cg.sample', { app: 'support-clock', loadedAt: 'x', projectKey: 'FPASS' });
    const r = await screen('removeSample');
    expect(r.ok).toBe(false);
    expect(fake.kv.get('cg.sample')).toBeDefined();
  });
});

describe('only a name in the public list leaves for the public list', () => {
  it('an unknown product name makes no outbound call for it', async () => {
    await load();
    const r = await screen('eolProduct', { slug: 'made-up-product' });
    expect(r.ok).toBe(false);
    expect(fake.fetches.filter((u) => u.includes('/products/made-up-product'))).toEqual([]);
  });
  it('a name in the list is read', async () => {
    await load();
    const r = await screen('eolProduct', { slug: 'nodejs' });
    expect(r.ok).toBe(true);
    expect(fake.fetches.some((u) => u.endsWith('/products/nodejs'))).toBe(true);
  });
});

describe('rule 2: screen reads run as the person', () => {
  it('the project list is read as the user', async () => {
    await load();
    await screen('getProjects');
    expect(fake.calls.every((c) => c.who === 'user')).toBe(true);
  });
});

describe('rule 1: the self check can be stripped from the production manifest', () => {
  it('removes the web trigger and its function and nothing else', async () => {
    const { stripSelftest } = await import('../scripts/strip-selftest.mjs');
    const out = stripSelftest(`modules:\n  jira:globalPage:\n    - key: a\n  webtrigger:\n    - key: selfcheck\n      function: selfcheck-fn\n  function:\n    - key: resolver\n      handler: index.handler\n    - key: selfcheck-fn\n      handler: index.selfcheck\napp:\n  runtime:\n    name: nodejs24.x\n`);
    expect(out).not.toContain('selfcheck');
    expect(out).not.toContain('webtrigger');
    expect(out).toContain('index.handler');
    expect(out).toContain('jira:globalPage');
  });
});

describe('removing the sample forgets every sample work item, also for a sample component that was deleted first', () => {
  it('a later load can make that work item again; a person\'s own entry stays', async () => {
    await load();
    fake.kv.set('cg.sample', { app: 'support-clock', loadedAt: 'x' });
    fake.kv.set('sc:components', [{ id: 'c01', name: 's', product: 'nodejs', version: '20', matters: 'low' }]); // c05 was deleted by the person
    fake.kv.set('sc:workitems', { c01: 'FPASS-1', c05: 'FPASS-5', 'u-1': 'FPASS-9' });
    fake.kv.set('sc:ledger', { app: 'support-clock', loadedAt: 'x', items: [] });
    const r = await screen('removeSample');
    expect(r.ok).toBe(true);
    expect(fake.kv.get('sc:workitems')).toEqual({ 'u-1': 'FPASS-9' });
  });
});

describe('"Remove the starter data" straight after a load, when the search has not caught up', () => {
  it('a labelled item the search does not return yet is still deleted; a real one stays', async () => {
    await load();
    fake.issues.set('9001', { id: '9001', key: 'FPASS-9001', labels: ['cg-sample'], summary: 'Just made' });
    fake.issues.set('9002', { id: '9002', key: 'FPASS-9002', labels: ['bug'], summary: 'Real work item' });
    const items = [{ kind: 'issue', id: '9001' }, { kind: 'issue', id: '9002' }, { kind: 'issue', id: '9003' }]; // 9003 is already gone
    fake.kv.set('sc:ledger', { app: 'support-clock', loadedAt: 'x', items });
    fake.kv.set('cg.sample', { app: 'support-clock', loadedAt: 'x' });
    fake.searchLags = true;
    const r = await screen('removeSample');
    expect(r.ok).toBe(true);
    expect(fake.issues.has('9001')).toBe(false);
    expect(fake.issues.has('9002')).toBe(true);
  });
});

describe('an empty site: Create a starter project', () => {
  it('only an administrator; one project named after the app; removed with the sample only when nothing else is in it', async () => {
    await load();
    fake.isAdmin = false;
    expect((await screen('createSampleProject')).ok).toBe(false);
    fake.isAdmin = true;
    expect(await screen('createSampleProject')).toMatchObject({ ok: true, key: 'SCDEMO', made: true });
    expect(fake.projects.get('SCDEMO')!.name).toBe('Support Clock starter');
    fake.kv.set('cg.sample', { app: 'support-clock', loadedAt: 'x', projectKey: 'SCDEMO' });
    fake.kv.set('sc:ledger', { app: 'support-clock', loadedAt: 'x', items: [] });
    const r = await screen('removeSample');
    expect(r.sampleProject).toBe('removed');
    expect(fake.projects.has('SCDEMO')).toBe(false);
  });
  it('a project that holds a person\'s work item is kept', async () => {
    await load();
    await screen('createSampleProject');
    real('7300');
    fake.kv.set('cg.sample', { app: 'support-clock', loadedAt: 'x', projectKey: 'SCDEMO' });
    fake.kv.set('sc:ledger', { app: 'support-clock', loadedAt: 'x', items: [] });
    expect((await screen('removeSample')).sampleProject).toBe('kept');
    expect(fake.projects.has('SCDEMO')).toBe(true);
  });
});

describe('From the graph: the teams of the person, with the project lead as the fallback', () => {
  const ctxScreen = async (payload: unknown) => fake.defs.getTeams({ payload, context: { cloudId: 'cloud-1', accountId: 'acc-dana' } }) as Promise<any>;
  it('lists the teams, read as the person', async () => {
    await load();
    fake.graph = { data: { atlassianUserInTeams: { edges: [{ node: { id: 't1', displayName: 'Platform team' } }] } } };
    const r = await ctxScreen({ projectKey: 'FPASS' });
    expect(r).toMatchObject({ ok: true, from: 'graph', teams: ['Platform team'], couldNotRead: null });
    expect(fake.graphCalls).toEqual(['user']);
  });
  it('an empty or refused graph falls back to the project lead and says so', async () => {
    await load();
    const r = await ctxScreen({ projectKey: 'FPASS' });
    expect(r).toMatchObject({ from: 'fallback', teams: [], lead: 'Priya Raman' });
    expect(r.couldNotRead).toContain('graph');
    fake.graph = { errors: [{ message: 'not allowed' }] };
    const refused = (await ctxScreen({ projectKey: 'FPASS' })).couldNotRead;
    expect(refused).toContain('Could not read:');
    expect(refused).not.toContain('not allowed'); // the gateway's words never reach a person
  });
});

describe('a screen left open cannot wipe what was added meanwhile', () => {
  const comp = (id: string) => ({ id, name: id, product: 'nodejs', version: '20', matters: 'normal' });
  it('a save made from an older list is refused; a save from the current one is taken', async () => {
    await load();
    const first = await screen('save', { name: 'components', value: [comp('u-1')], rev: 0 });
    expect(first.ok).toBe(true);
    const stale = await screen('save', { name: 'components', value: [], rev: 0 });
    expect(stale.ok).toBe(false);
    expect(stale.error).toContain('changed since you opened it');
    expect((fake.kv.get('sc:components') as unknown[])).toHaveLength(1);
    expect((await screen('save', { name: 'components', value: [], rev: first.rev })).ok).toBe(true);
  });
  it('getState gives the number a save must name', async () => {
    await load();
    await screen('save', { name: 'components', value: [comp('u-1')], rev: 0 });
    expect((await screen('getState')).state.rev).toBe(1);
  });
  it('a product that is not in the public list is not stored (so it never leaves for the list)', async () => {
    await load();
    const r = await screen('save', { name: 'components', value: [{ ...comp('u-1'), product: 'our secret thing' }], rev: 0 });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('not in the public list');
  });
});

describe('the starter project by its id, no error halfway, a neutral name', () => {
  const made = async () => {
    await load();
    await screen('createSampleProject');
    fake.kv.set('cg.sample', { app: 'support-clock', loadedAt: 'x', projectKey: 'SCDEMO' });
    fake.kv.set('sc:ledger', { app: 'support-clock', loadedAt: 'x', items: [] });
  };
  it('is named without the word sample', async () => {
    await made();
    expect(fake.projects.get('SCDEMO')!.name).toBe('Support Clock starter');
  });
  it('another project with the same key stays', async () => {
    await made();
    fake.kv.set('sc:sampleProject', { key: 'SCDEMO', id: '999' });
    expect((await screen('removeSample')).ok).toBe(true);
    expect(fake.projects.has('SCDEMO')).toBe(true);
  });
  it('a project administrator without the site right keeps the project and gets the normal answer', async () => {
    await made();
    fake.isAdmin = false;
    const r = await screen('removeSample');
    expect(r).toMatchObject({ ok: true, sampleProject: 'kept-admin' });
  });
});

describe('the weekly personal data report', () => {
  const at = '2026-12-01T10:00:00.000Z';
  const exception = (name: string, id: string) => ({ kind: 'exception', reason: 'waiting for the vendor', approver: name, approverId: id, approverReadAt: at, decidedAt: '2026-12-01', until: '2027-02-01' });
  const comp = (cid: string, extra: object) => ({ id: cid, name: cid, product: 'nodejs', version: '20', matters: 'normal', ...extra });
  const stored = () => fake.kv.get('sc:components') as any[];

  it('a closed account that approved an exception loses its name and account id; the exception stays', async () => {
    const m = await load();
    fake.kv.set('sc:components', [comp('u-1', { decision: exception('Gone Person', 'acc-gone') }), comp('u-2', { decision: exception('Here Person', 'acc-here') })]);
    fake.kv.set('sc:rev', 4);
    await m.eraseClosedAccounts();
    expect(stored()[0].decision).toEqual({ kind: 'exception', reason: 'waiting for the vendor', approver: 'Former member', decidedAt: '2026-12-01', until: '2027-02-01' });
    expect(stored()[1].decision).toEqual(exception('Here Person', 'acc-here'));
    expect(fake.kv.get('sc:rev')).toBe(5); // an open screen must read again
    expect(fake.reported.map((a) => a.accountId).sort()).toEqual(['acc-gone', 'acc-here']);
    expect(fake.reported.every((a) => a.updatedAt === at)).toBe(true);
  });
  it('a closed account that asked for an exception loses its name and account id', async () => {
    const m = await load();
    fake.kv.set('sc:components', [comp('u-1', { request: { state: 'requested', componentId: 'u-1', reason: 'r', requestedOn: '2026-12-01', until: '2027-02-01', requestedBy: 'Gone Person', requestedById: 'acc-gone', requestedByReadAt: at } })]);
    await m.eraseClosedAccounts();
    expect(stored()[0].request).toEqual({ state: 'requested', componentId: 'u-1', reason: 'r', requestedOn: '2026-12-01', until: '2027-02-01', requestedBy: 'Former member' });
  });
  it('a name kept with no account id cannot be reported, so it is removed', async () => {
    const m = await load();
    fake.kv.set('sc:components', [comp('u-1', { request: { state: 'requested', componentId: 'u-1', reason: 'r', requestedOn: '2026-12-01', until: '2027-02-01', requestedBy: 'Somebody' } })]);
    await m.eraseClosedAccounts();
    expect(stored()[0].request.requestedBy).toBeUndefined();
    expect(fake.reported).toEqual([]);
  });
  it('an account that Atlassian marks as changed gets its new name', async () => {
    const m = await load();
    fake.kv.set('sc:components', [comp('u-1', { decision: exception('Old Name', 'acc-renamed') })]);
    await m.eraseClosedAccounts();
    expect(stored()[0].decision).toMatchObject({ approver: 'New Name', approverId: 'acc-renamed' });
    expect(stored()[0].decision.approverReadAt > at).toBe(true);
  });
  it('a screen left open does not bring an erased name back', async () => {
    const m = await load();
    const open = [comp('u-1', { decision: exception('Gone Person', 'acc-gone') })];
    fake.kv.set('sc:components', open);
    await m.eraseClosedAccounts();
    await screen('save', { name: 'components', value: structuredClone(open) });
    expect(JSON.stringify(stored())).not.toContain('Gone Person');
    expect(JSON.stringify(stored())).not.toContain('acc-gone');
  });
  it('an approval on the screen stores when the name was read; a request in chat stores the account id', async () => {
    const m = await load();
    await screen('save', { name: 'components', value: [comp('u-1', { name: 'API', decision: { kind: 'exception', reason: 'r', approver: 'you', decidedAt: '2026-12-01', until: '2027-02-01' } }), comp('u-2', { name: 'Workers' })] });
    expect(stored()[0].decision).toMatchObject({ approver: 'Dana Okafor', approverId: 'acc-dana' });
    expect(Date.parse(stored()[0].decision.approverReadAt)).toBeGreaterThan(0);
    const until = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    await m.requestExceptionAction({ component: 'Workers', reason: 'r', until });
    expect(stored()[1].request).toMatchObject({ requestedBy: 'Dana Okafor', requestedById: 'acc-dana' });
    expect(Date.parse(stored()[1].request.requestedByReadAt)).toBeGreaterThan(0);
  });
  it('a screen cannot plant a name or an account id on a request', async () => {
    await load();
    await screen('save', { name: 'components', value: [comp('u-1', { request: { state: 'requested', componentId: 'u-1', reason: 'r', requestedOn: '2026-12-01', until: '2027-02-01', requestedBy: 'Typed Name', requestedById: 'acc-typed' } })] });
    expect(JSON.stringify(stored())).not.toMatch(/Typed Name|acc-typed/);
  });
});

// a retry waits between tries, so the timers are run by the test
const run = async <T>(p: Promise<T>): Promise<T> => { await vi.runAllTimersAsync(); return p; };
const sampleIssues = () => [...fake.issues.values()].filter((x) => x.labels.includes('cg-sample'));

describe('a refused bulk create', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout'] }); });
  afterEach(() => { vi.useRealTimers(); });
  const items = Array.from({ length: 3 }, (_, i) => ({ componentId: `c0${i + 1}`, summary: `Upgrade ${i}`, description: 'x' }));
  const make = () => run(screen('createWorkItems', { projectKey: 'FPASS', sample: true, items }));

  it('says the reason of the work tracker, never "[object Object]"', async () => {
    await load();
    fake.refuseAlways = true;
    const r = await make();
    expect(r.ok).toBe(false);
    expect(r.error).toContain("fixVersions: Version with name '8.1.0' is not found");
    expect(r.error).not.toContain('[object Object]');
    expect(fake.bulkSizes.length).toBeGreaterThan(1); // it tried again before it gave up
  });
  it('tries again, so the first click works when the refusal passes', async () => {
    await load();
    fake.refuse.push('all');
    const r = await make();
    expect(r).toMatchObject({ ok: true, created: 3 });
    expect(sampleIssues()).toHaveLength(3);
  });
  it('sends only the refused ones again, and keeps each work item with its own component', async () => {
    await load();
    fake.refuse.push([1]);
    const r = await make();
    expect(fake.bulkSizes).toEqual([3, 1]);
    expect(r).toMatchObject({ ok: true, created: 3 });
    const titles = Object.fromEntries(Object.entries(r.map as Record<string, string>).map(([c, key]) => [c, [...fake.issues.values()].find((x) => x.key === key)!.summary]));
    expect(titles).toEqual({ c01: 'Upgrade 0', c02: 'Upgrade 1', c03: 'Upgrade 2' });
  });
  it('every work item that was made is on the list for removal, also when another part is refused', async () => {
    await load();
    const many = Array.from({ length: 20 }, (_, i) => ({ componentId: `c${i + 10}`, summary: `Upgrade ${i}`, description: 'x' }));
    fake.refuse.push([], 'all', 'all', 'all', 'all', 'all');
    const r = await run(screen('createWorkItems', { projectKey: 'FPASS', sample: true, items: many }));
    expect(r.ok).toBe(false);
    expect((fake.kv.get('sc:ledger') as any).items).toHaveLength(sampleIssues().length);
    expect(sampleIssues().length).toBeGreaterThan(0);
  });
});

describe('every GraphQL operation has a name the gateway accepts', () => {
  it('the query that is sent starts with an operation named midknight_...', async () => {
    await load();
    await screen('getTeams', { projectKey: 'FPASS' });
    expect(fake.graphQueries.length).toBeGreaterThan(0);
    for (const q of fake.graphQueries) expect(q).toMatch(/^\s*query\s+midknight_[A-Za-z0-9]{4,80}\b/);
  });
  it('a refusal of the gateway is never printed to a person; the line is in plain words', async () => {
    await load();
    fake.graph = { errors: [{ message: 'You must set an operation name of the shape `[company]_[operation]`' }] };
    const r = await screen('getTeams', { projectKey: 'FPASS' });
    expect(r.couldNotRead).toBe('Could not read: teams. The app shows the project lead instead.');
  });
});

describe('the server holds the rules itself', () => {
  const comp = (cid: string, extra: object = {}) => ({ id: cid, name: cid, product: 'nodejs', version: '20', release: '20', matters: 'normal', ...extra });
  const exception = (until: string, reason = 'waiting for the vendor') => ({ kind: 'exception', reason, approver: 'you', decidedAt: '2026-12-01', until });
  const save = (value: unknown[]) => screen('save', { name: 'components', value });

  it('refuses an exception with no reason, a bad date or one past the limit', async () => {
    await load();
    expect((await save([comp('u-1', { decision: exception('2027-02-01', '  ') })])).error).toContain('A reason is needed');
    expect((await save([comp('u-1', { decision: exception('soon') })])).error).toContain('real day');
    expect((await save([comp('u-1', { decision: exception('2028-02-01') })])).error).toContain('at most 180 days');
    expect(fake.kv.get('sc:components')).toBeUndefined();
    expect((await save([comp('u-1', { decision: exception('2027-02-01') })])).ok).toBe(true);
  });
  it('forgets the old work item when a component is upgraded or deleted, so a new one can be opened', async () => {
    await load();
    await save([comp('u-1'), comp('u-2')]);
    fake.kv.set('sc:workitems', { 'u-1': 'FPASS-1', 'u-2': 'FPASS-2' });
    await save([comp('u-1', { version: '24', release: '24', decision: { kind: 'upgraded', date: '2026-12-01', toRelease: '24' } }), comp('u-2')]);
    expect(fake.kv.get('sc:workitems')).toEqual({ 'u-2': 'FPASS-2' });
    await save([comp('u-1', { version: '24', release: '24' })]);
    expect(fake.kv.get('sc:workitems')).toEqual({});
  });
  it('only an administrator deletes a component that an exception or a request holds', async () => {
    await load();
    await save([comp('u-1', { decision: exception('2027-02-01') }), comp('u-2')]);
    fake.isAdmin = false;
    expect((await save([comp('u-2')])).error).toContain('Only a Jira administrator');
    expect((await save([(fake.kv.get('sc:components') as any[])[0]])).ok).toBe(true); // u-2 holds nothing
  });
});

describe('the daily run opens work items by itself, when an administrator asked for it', () => {
  const comp = (cid: string, extra: object = {}) => ({ id: cid, name: cid, product: 'nodejs', version: '20', release: '20', matters: 'normal', mayOpen: true, ...extra });
  const issues = () => [...fake.issues.values()];

  it('does nothing until it is switched on and a project is chosen', async () => {
    const m = await load();
    fake.kv.set('sc:components', [comp('u-1')]);
    await m.dailyRun();
    fake.kv.set('sc:settings', { autoOpen: true });
    await m.dailyRun();
    expect(issues()).toHaveLength(0);
  });
  it('opens one work item for each component that reached its lead time, never a second one', async () => {
    const m = await load();
    fake.kv.set('sc:settings', { autoOpen: true, projectKey: 'FPASS' });
    fake.kv.set('sc:components', [comp('u-1'), comp('u-2', { decision: { kind: 'retired', date: '2026-01-01' } }), comp('u-3', { decision: { kind: 'exception', reason: 'r', approver: 'A', decidedAt: '2026-01-01', until: '2099-01-01' } })]);
    await m.dailyRun();
    await m.dailyRun();
    expect(issues().map((x) => x.summary)).toEqual([expect.stringContaining('u-1')]);
    expect(Object.keys(fake.kv.get('sc:workitems') as object)).toEqual(['u-1']);
  });
  it('leaves the starter entries alone, so removing them leaves nothing behind', async () => {
    const m = await load();
    fake.kv.set('sc:settings', { autoOpen: true, projectKey: 'FPASS', sample: true });
    fake.kv.set('sc:components', [comp('c01')]);
    await m.dailyRun();
    expect(issues()).toHaveLength(0);
  });
  it('only an administrator switches it on', async () => {
    await load();
    fake.isAdmin = false;
    expect((await screen('save', { name: 'settings', value: { autoOpen: true } })).ok).toBe(false);
  });
  it('a typed date needs a real day and a web address for its source', async () => {
    await load();
    const save = (typedDate: object) => screen('save', { name: 'components', value: [comp('u-1', { typedDate })] });
    expect((await save({ date: 'soon', source: 'https://example.com/a' })).error).toContain('real day');
    expect((await save({ date: '2027-01-01', source: 'a friend' })).error).toContain('web address');
    expect((await save({ date: '2027-01-01', source: 'https://example.com/a' })).ok).toBe(true);
  });
});

describe('the server', () => {
  const comp = (cid: string, extra: object = {}) => ({ id: cid, name: cid, product: 'nodejs', version: '20', release: '20', matters: 'normal', ...extra });
  const save = (value: unknown[]) => screen('save', { name: 'components', value });

  it('refuses a save that does not say which list it saw', async () => {
    await load();
    const r = await fake.defs.save({ payload: { name: 'components', value: [comp('u-1')] }, context: {} }) as any;
    expect(r.ok).toBe(false);
    expect(r.error).toContain('list changed');
  });
  it('keeps every decision a component has had', async () => {
    await load();
    await save([comp('u-1', { decision: { kind: 'retired', date: '2026-11-01' } })]);
    await save([comp('u-1')]);
    await save([comp('u-1', { decision: { kind: 'exception', reason: 'r', approver: 'you', decidedAt: '2026-12-01', until: '2027-02-01' }, history: [] })]);
    const h = ((await screen('getState')).state.components[0] as any).history;
    expect(h.map((d: any) => d.kind)).toEqual(['retired', 'exception']);
    expect(h[1].approver).toBe('Dana Okafor');
  });
  it('keeps a long list in pieces', async () => {
    await load();
    const many = Array.from({ length: 600 }, (_, i) => comp(`u-${i}`, { where: 'x'.repeat(400) }));
    expect((await save(many)).ok).toBe(true);
    expect((await screen('getState')).state.components).toHaveLength(600);
    for (const [, v] of fake.kv) expect(JSON.stringify(v).length).toBeLessThan(200_000);
  });
  it('anyone who can see the list may ask for an exception, within the rules; nothing is held until approved', async () => {
    await load();
    await save([comp('u-1')]);
    fake.isAdmin = false;
    expect((await screen('requestException', { id: 'u-1', reason: '', until: '2027-02-01' })).ok).toBe(false);
    const far = new Date(Date.now() + 900 * 86400000).toISOString().slice(0, 10);
    expect((await screen('requestException', { id: 'u-1', reason: 'r', until: far })).error).toContain('at most');
    const until = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    expect((await screen('requestException', { id: 'u-1', reason: 'vendor is late', until })).ok).toBe(true);
    const c = (await screen('getState')).state.components[0] as any;
    expect(c.request).toMatchObject({ state: 'requested', reason: 'vendor is late', until, requestedBy: 'Dana Okafor', requestedById: 'acc-dana' });
    expect(c.decision).toBeUndefined();
    expect((await screen('getState')).state.isAdmin).toBe(false);
  });
  it('says which upgrade work items are done', async () => {
    await load();
    fake.issues.set('7', { id: '7', key: 'FPASS-7', labels: ['done-in-test'], summary: 'x' });
    fake.kv.set('sc:workitems', { 'u-1': 'FPASS-7' });
    const r = await screen('getState');
    expect(r.state.doneItems).toEqual(['FPASS-7']);
  });
});

describe('the history is covered by the weekly personal data report', () => {
  const at = '2026-12-01T10:00:00.000Z';
  const old = { kind: 'exception', reason: 'r', approver: 'Gone Person', approverId: 'acc-gone', approverReadAt: at, decidedAt: '2026-01-01', until: '2026-03-01' };
  it('reports the account and erases its name from every past decision', async () => {
    const m = await load();
    fake.kv.set('sc:components', [{ id: 'u-1', name: 'u-1', product: 'nodejs', version: '20', matters: 'normal', history: [old] }]);
    await m.eraseClosedAccounts();
    expect(fake.reported.map((a) => a.accountId)).toEqual(['acc-gone']);
    expect(JSON.stringify(fake.kv.get('sc:components'))).not.toMatch(/Gone Person|acc-gone/);
    expect((fake.kv.get('sc:components') as any[])[0].history[0].approver).toBe('Former member');
  });
});

describe('settings and the panel', () => {
  it('lets a person who is not an administrator start on a new site', async () => {
    await load();
    fake.isAdmin = false;
    const r = await screen('save', { name: 'settings', value: { leadDays: { high: 180, normal: 90, low: 30 }, exceptionMaxDays: 180, started: true } });
    expect(r.error).toBeUndefined();
    expect(r.ok).toBe(true);
  });
  it('the panel shows only the component of the work item it is on', async () => {
    await load();
    fake.kv.set('sc:components', [{ id: 'u1', name: 'billing', product: 'nodejs', version: '18', release: '18', matters: 'high', owner: 'Platform team' }]);
    fake.kv.set('sc:workitems', { u1: 'FPASS-9' });
    const p = await fake.defs.getPanel({ payload: {}, context: { extension: { issue: { key: 'FPASS-9' } } } });
    expect(p).toMatchObject({ ok: true, component: { name: 'billing', owner: 'Platform team' } });
    const none = await fake.defs.getPanel({ payload: {}, context: { extension: { issue: { key: 'FPASS-1' } } } });
    expect(none.component).toBeNull();
  });
});

describe('a person who may not delete single work items (seen live: the maker of a starter project cannot)', () => {
  afterEach(() => { fake.canDelete = true; });
  const plan = [{ componentId: 'c01', summary: 'Upgrade a', description: 'd' }];
  it('removes the whole starter project when only the sample is in it', async () => {
    await load();
    await screen('createSampleProject');
    expect((await screen('createWorkItems', { projectKey: 'SCDEMO', items: plan, sample: true })).ok).toBe(true);
    fake.canDelete = false;
    const r = await screen('removeSample');
    expect(r.error).toBeUndefined();
    expect(r.sampleProject).toBe('removed');
    expect(fake.projects.has('SCDEMO')).toBe(false);
    expect(fake.kv.get('cg.sample')).toBeUndefined();
  });
  it('does not put a sample where it could not take it out again', async () => {
    await load();
    fake.canDelete = false;
    expect((await screen('checkSampleProject', { projectKey: 'FPASS' })).error).toContain('cannot delete work items');
    expect((await screen('createWorkItems', { projectKey: 'FPASS', items: plan, sample: true })).error).toContain('cannot delete work items');
  });
  it('says why Jira refused, and "Forget the starter data" takes it out of the app', async () => {
    await load();
    expect((await screen('createWorkItems', { projectKey: 'FPASS', items: plan, sample: true })).ok).toBe(true);
    fake.canDelete = false;
    const r = await screen('removeSample');
    expect(r.error ?? r.hint).toContain('Forget the starter data');
    const f = await screen('removeSample', { forget: true });
    expect(f.ok).toBe(true);
    expect(fake.kv.get('cg.sample')).toBeUndefined();
    expect(fake.issues.size).toBeGreaterThan(0);
  });
});

describe('the server takes nobody\'s word for the day or the release', () => {
  const comp = (cid: string, extra: object = {}) => ({ id: cid, name: cid, product: 'nodejs', version: '20', release: '20', matters: 'normal', ...extra });
  const save = (value: unknown[]) => screen('save', { name: 'components', value });
  const today = () => new Date().toISOString().slice(0, 10);
  const plus = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

  it('dates an exception itself, so a moved "as of" day cannot stretch the limit', async () => {
    await load();
    const far = { kind: 'exception', reason: 'later', approver: 'you', decidedAt: plus(170), until: plus(340) };
    expect((await save([comp('u-1', { decision: far })])).error).toContain('at most 180 days');
    await save([comp('u-1', { decision: { ...far, until: plus(60) } })]);
    expect((fake.kv.get('sc:components') as any[])[0].decision.decidedAt).toBe(today());
  });
  it('refuses "upgraded" to a release that is already out of support', async () => {
    await load();
    await save([comp('u-1')]);
    const r = await save([comp('u-1', { version: '18', release: '18', decision: { kind: 'upgraded', date: today(), toRelease: '18' } })]);
    expect(r.ok).toBe(false);
    expect((fake.kv.get('sc:components') as any[])[0].release).toBe('20');
  });
  it('marks the sample before anything that can fail, so it can always be removed', async () => {
    await load();
    fake.refuseAlways = true;
    vi.useFakeTimers();
    await run(screen('createWorkItems', { projectKey: 'FPASS', sample: true, items: [{ componentId: 'c01', summary: 'S', description: 'x' }] }));
    vi.useRealTimers();
    expect(fake.kv.get('cg.sample')).toBeDefined();
  });
  it('lets only an administrator start a sample', async () => {
    await load();
    fake.isAdmin = false;
    expect((await screen('checkSampleProject', { projectKey: 'FPASS' })).error).toContain('Only a Jira administrator');
  });
  it('opens each owner\'s work in the owner\'s own project', async () => {
    await load();
    fake.kv.set('sc:settings', { projectKey: 'FPASS', ownerProjects: { 'Payments team': 'PAY' } });
    fake.kv.set('sc:components', [comp('u-1', { owner: 'Payments team' }), comp('u-2')]);
    await screen('createWorkItems', { projectKey: 'FPASS', items: [{ componentId: 'u-1', summary: 'a', description: 'x' }, { componentId: 'u-2', summary: 'b', description: 'x' }] });
    expect(fake.bulkProjects.sort()).toEqual(['FPASS', 'PAY']);
  });
  it('says on the work item, once, that an exception has run out', async () => {
    const m = await load();
    fake.kv.set('sc:settings', { autoOpen: true, projectKey: 'FPASS' });
    fake.kv.set('sc:components', [comp('u-1', { decision: { kind: 'exception', reason: 'r', approver: 'A', decidedAt: plus(-40), until: plus(-1) } })]);
    fake.kv.set('sc:workitems', { 'u-1': 'FPASS-1' });
    await m.dailyRun();
    await m.dailyRun();
    expect(fake.comments).toHaveLength(1);
    expect(fake.comments[0].text).toContain('The exception ended');
  });
});

describe('after the sample is gone, the app can be started again (seen live)', () => {
  afterEach(() => { fake.canDelete = true; });
  const loaded = (extra: object[] = []) => {
    fake.kv.set('sc:components', [{ id: 'c01', name: 's', product: 'nodejs', version: '20', matters: 'low' }, ...extra]);
    fake.kv.set('sc:settings', { started: true, sample: true, asOf: '2026-12-15', projectKey: 'FPASS', exceptionMaxDays: 90 });
    fake.kv.set('sc:ledger', { app: 'support-clock', loadedAt: 'x', items: [] });
    fake.kv.set('cg.sample', { app: 'support-clock', loadedAt: 'x', projectKey: 'FPASS' });
  };
  it('goes back to the first screen, and forgets the project the sample chose', async () => {
    for (const forget of [false, true]) {
      await load();
      loaded();
      expect((await screen('removeSample', forget ? { forget: true } : {})).ok).toBe(true);
      expect(fake.kv.get('sc:settings')).toEqual({ exceptionMaxDays: 90 });
    }
  });
  it('keeps the started page and the project when the person has entries of their own', async () => {
    await load();
    loaded([{ id: 'u-1', name: 'mine', product: 'nodejs', version: '22', matters: 'high' }]);
    await screen('removeSample', { forget: true });
    expect(fake.kv.get('sc:settings')).toEqual({ started: true, exceptionMaxDays: 90, projectKey: 'FPASS' });
  });
});

describe('the server', () => {
  const comp = (cid: string, extra: object = {}) => ({ id: cid, name: cid, product: 'nodejs', version: '20', release: '20', matters: 'normal', ...extra });
  const today = () => new Date().toISOString().slice(0, 10);

  it('dates a retirement itself', async () => {
    await load();
    await screen('save', { name: 'components', value: [comp('u-1', { decision: { kind: 'retired', date: '2031-01-01' } })] });
    expect((fake.kv.get('sc:components') as any[])[0].decision.date).toBe(today());
  });
  it('says that an exception ran out also when opening work items by itself is off', async () => {
    const m = await load();
    fake.kv.set('sc:settings', { projectKey: 'FPASS' });
    fake.kv.set('sc:components', [comp('u-1', { decision: { kind: 'exception', reason: 'r', approver: 'A', decidedAt: '2026-01-01', until: '2026-02-01' } })]);
    fake.kv.set('sc:workitems', { 'u-1': 'FPASS-1' });
    await m.dailyRun();
    expect(fake.comments).toHaveLength(1);
    expect(fake.issues.size).toBe(0);
  });
  it('keeps account ids off the panel', async () => {
    await load();
    fake.kv.set('sc:components', [comp('u-1', { decision: { kind: 'exception', reason: 'r', approver: 'A', approverId: 'acc-secret', decidedAt: '2026-01-01', until: '2099-01-01' } })]);
    fake.kv.set('sc:workitems', { 'u-1': 'FPASS-1' });
    const r = await fake.defs.getPanel({ payload: {}, context: { extension: { issue: { key: 'FPASS-1' } } } });
    expect(JSON.stringify(r)).not.toContain('acc-secret');
  });
  it('checks a file for the screen with the same code the agent uses', async () => {
    await load();
    const r = await screen('checkFile', { file: 'Dockerfile', text: 'FROM node:20' });
    expect(r.result.line).toContain('1 runtime read in Dockerfile');
    expect(fake.kvWrites.filter((k) => k.includes('components'))).toEqual([]);
  });
});

describe('a starter project that also holds something else (seen live)', () => {
  afterEach(() => { fake.canDelete = true; });
  it('removes only what the sample made, keeps the project and what is not its own', async () => {
    await load();
    await screen('createSampleProject');
    expect((await screen('createWorkItems', { projectKey: 'SCDEMO', items: [{ componentId: 'c01', summary: 'Upgrade a', description: 'd' }], sample: true })).ok).toBe(true);
    const remove = () => screen('removeSample');
    fake.issues.set('9999', { id: '9999', key: 'X-9999', labels: ['cg-sample', 'sc-c01'], summary: 'theirs' });
    fake.canDelete = false;
    fake.calls.length = 0;
    const r = await remove();
    expect(r.error).toBeUndefined();
    expect(r.sampleProject).toBe('kept');
    expect([...fake.issues.keys()]).toEqual(['9999']);
    expect(fake.projects.has('SCDEMO')).toBe(true);
    expect(fake.calls.some((c) => c.who === 'app' && c.method === 'DELETE' && /\/issue\//.test(c.path))).toBe(true);
    expect(fake.calls.some((c) => c.method === 'DELETE' && /\/project\//.test(c.path) && !/properties/.test(c.path))).toBe(false);
  });
  it('deletes nothing as the app for a person who is no site administrator', async () => {
    await load();
    await screen('createSampleProject');
    expect((await screen('createWorkItems', { projectKey: 'SCDEMO', items: [{ componentId: 'c01', summary: 'Upgrade a', description: 'd' }], sample: true })).ok).toBe(true);
    const remove = () => screen('removeSample');
    fake.issues.set('9999', { id: '9999', key: 'X-9999', labels: ['cg-sample', 'sc-c01'], summary: 'theirs' });
    fake.canDelete = false;
    fake.isAdmin = false;
    fake.calls.length = 0;
    await remove();
    expect(fake.calls.filter((c) => c.who === 'app' && c.method === 'DELETE')).toEqual([]);
  });
});

describe('the upgrade is recorded from the panel', () => {
  const comp = { id: 'u-1', name: 'x', product: 'nodejs', version: '20', release: '20', matters: 'normal' };
  const panel = (payload: unknown, key = 'FPASS-1') => fake.defs.upgradeFromPanel({ payload, context: { extension: { issue: { key } } } }) as Promise<any>;
  beforeEach(async () => { await load(); fake.kv.set('sc:components', [comp]); fake.kv.set('sc:workitems', { 'u-1': 'FPASS-1' }); });

  it('moves the component of that work item to a release in support', async () => {
    const r = await panel({ version: '24', id: 'u-999' });
    expect(r.ok).toBe(true);
    expect((fake.kv.get('sc:components') as any[])[0]).toMatchObject({ release: '24', decision: { kind: 'upgraded', toRelease: '24' } });
  });
  it('refuses a release out of support, and a work item it did not open', async () => {
    expect((await panel({ version: '18' })).ok).toBe(false);
    expect((await panel({ version: '24' }, 'FPASS-9')).ok).toBe(false);
    expect((fake.kv.get('sc:components') as any[])[0].release).toBe('20');
  });
});

describe('a starter project is deleted only when nothing in it is anyone else\'s (a project was lost live)', () => {
  afterEach(() => { fake.canDelete = true; fake.emptyFirstPage = false; fake.appSees = []; fake.components = []; fake.theirVersions = []; });
  const cases: [string, () => void][] = [
    ['another app\'s work item behind an empty first page', () => { fake.issues.set('9999', { id: '9999', key: 'X-9999', labels: ['cg-sample'], summary: 'theirs' }); fake.emptyFirstPage = true; }],
    ['a work item the person cannot see', () => { fake.issues.set('9999', { id: '9999', key: 'X-9999', labels: [], summary: 'hidden' }); fake.appSees = ['9999']; }],
    ['a component somebody added', () => { fake.components = [{ id: '777', name: 'Ours' }]; }],
    ['a release somebody added', () => { fake.theirVersions = [{ id: '778', name: '9.9' }]; }],
  ];
  it.each(cases)('keeps the project for %s', async (_what, add) => {
    await load();
    await screen('createSampleProject');
    expect((await screen('createWorkItems', { projectKey: 'SCDEMO', items: [{ componentId: 'c01', summary: 'Upgrade a', description: 'd' }], sample: true })).ok).toBe(true);
    const remove = () => screen('removeSample');
    add();
    fake.calls.length = 0;
    const r = await remove();
    expect(r.error).toBeUndefined();
    expect(fake.calls.filter((c) => c.method === 'DELETE' && /^\/rest\/api\/3\/project\/SCDEMO(\?|$)/.test(c.path))).toEqual([]);
    expect(fake.projects.has('SCDEMO')).toBe(true);
  });
});

describe('a load into a project that is not there (seen live in a sibling app)', () => {
  it('says so before anything is written, and points at the other way', async () => {
    await load();
    const r = await screen('checkSampleProject', { projectKey: 'GONE' });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('The project GONE is not there any more.');
    expect(r.error).toContain('Create a starter project and load it');
  });
});

describe('what the app writes by itself comes from someone who may write it', () => {
  const comp = (cid: string, extra: object = {}) => ({ id: cid, name: cid, product: 'nodejs', version: '20', release: '20', matters: 'normal', ...extra });
  const issues = () => [...fake.issues.values()];
  const save = (value: unknown[]) => screen('save', { name: 'components', value });
  const kept = () => fake.kv.get('sc:components') as any[];
  const on = () => fake.kv.set('sc:settings', { autoOpen: true, projectKey: 'FPASS' });
  afterEach(() => { fake.canCreate = true; fake.projectType = 'software'; fake.noteInternal = true; });

  it('opens no work item for an entry added by a person who may not create one there', async () => {
    const m = await load();
    on();
    fake.canCreate = false;
    expect((await save([comp('u-1')])).ok).toBe(true);
    await m.dailyRun();
    expect(issues()).toHaveLength(0);
    fake.canCreate = true;
    await save([...kept(), comp('u-2')]);
    await m.dailyRun();
    expect(Object.keys(fake.kv.get('sc:workitems') as object)).toEqual(['u-2']);
  });
  it('takes no screen\'s word for it', async () => {
    const m = await load();
    on();
    fake.canCreate = false;
    await save([comp('u-1', { mayOpen: true })]);
    await m.dailyRun();
    expect(issues()).toHaveLength(0);
  });
  it('takes the right away when someone who may not create there changes the words', async () => {
    const m = await load();
    on();
    await save([comp('u-1')]);
    fake.canCreate = false;
    await save([{ ...kept()[0], name: 'read this instead' }]);
    await m.dailyRun();
    expect(issues()).toHaveLength(0);
  });
  it('an administrator who switches it on clears what is on the list', async () => {
    const m = await load();
    fake.kv.set('sc:settings', { projectKey: 'FPASS' });
    fake.kv.set('sc:components', [comp('u-1')]);
    expect((await screen('save', { name: 'settings', value: { autoOpen: true, projectKey: 'FPASS' } })).ok).toBe(true);
    await m.dailyRun();
    expect(issues()).toHaveLength(1);
  });
  const ended = (type: string) => {
    fake.projectType = type;
    fake.comments.length = 0;
    fake.calls.length = 0;
    fake.kv.set('sc:settings', { projectKey: 'FPASS' });
    fake.kv.set('sc:components', [comp('u-1', { name: 'typed by anyone', decision: { kind: 'exception', reason: 'r', approver: 'A', decidedAt: '2026-01-01', until: '2026-02-01' } })]);
    fake.kv.set('sc:workitems', { 'u-1': 'FPASS-1' });
    fake.kv.delete('sc:reminded');
  };
  const removals = () => fake.calls.filter((c) => c.method === 'DELETE' && c.path.includes('/comment/'));
  it('the comment on an ended exception carries no typed words, and is internal where customers are', async () => {
    const m = await load();
    ended('software');
    await m.dailyRun();
    expect(fake.comments[0].text).toContain('The exception ended on 2026-02-01');
    expect(fake.comments[0].text).not.toContain('typed by anyone');
    expect(fake.comments[0].text).not.toContain('sd.public.comment');
    ended('service_desk');
    await m.dailyRun();
    expect(fake.comments[0].text).toContain('sd.public.comment');
    expect(removals()).toHaveLength(0);
  });
  it('and is taken back if Jira does not keep it internal', async () => {
    const m = await load();
    ended('service_desk');
    fake.noteInternal = false;
    await m.dailyRun();
    expect(removals().map((c) => c.path)).toEqual(['/rest/api/3/issue/FPASS-1/comment/1']);
  });
});
