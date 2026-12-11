// Security tests of the server side (docs/BUILD.md "Security rules"), with Forge replaced by small fakes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({
  canDelete: true,
  emptyFirstPage: false, appSees: [] as string[], components: [] as { id: string; name: string }[], theirVersions: [] as { id: string; name: string }[],
  versions: [] as { id: string; name: string }[],
  versionAuth: false,
  kv: new Map<string, unknown>(),
  graph: {} as any,
  canEdit: true,
  jql: [] as string[],
  graphCalls: [] as string[],
  projects: new Map<string, { id: string; key: string; name: string }>(),
  searchLags: false,
  kvWrites: [] as string[],
  issues: new Map<string, { id: string; key: string; labels: string[]; summary: string }>(),
  nextId: 1000,
  isAdmin: true,
  isProjectAdmin: true,
  calls: [] as { who: 'user' | 'app'; method: string; path: string }[],
  refuse: [] as (number[] | 'all')[],
  refuseAlways: false,
  bulkSizes: [] as number[],
  graphQueries: [] as string[],
  defs: {} as Record<string, (req: unknown) => Promise<any>>,
}));

vi.mock('@forge/kvs', () => ({
  kvs: {
    get: async (k: string) => fake.kv.get(k),
    set: async (k: string, v: unknown) => { fake.kvWrites.push(k); fake.kv.set(k, structuredClone(v)); },
    delete: async (k: string) => { fake.kvWrites.push(`delete ${k}`); fake.kv.delete(k); },
  },
}));
vi.mock('@forge/resolver', () => ({
  default: class { define(n: string, f: (r: unknown) => Promise<any>) { fake.defs[n] = f; } getDefinitions() { return fake.defs; } },
}));
vi.mock('@forge/api', () => {
  const route = (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, x, i) => a + x + (i < v.length ? encodeURIComponent(String(v[i])) : ''), '');
  const requester = (who: 'user' | 'app') => ({
    requestTeamworkGraph: async (q: string, v: { id: string }) => {
      fake.graphQueries.push(q);
      fake.graphCalls.push(`${who} ${v.id}`);
      return { ok: true, status: 200, json: async () => fake.graph };
    },
    requestJira: async (path: string, init: { method?: string; body?: string }) => {
      const method = init?.method ?? 'GET';
      fake.calls.push({ who, method, path: String(path) });
      const body = init?.body ? JSON.parse(init.body) : undefined;
      const json = (o: unknown, status = 200) => ({ ok: status < 400, status, statusText: '', text: async () => JSON.stringify(o) });
      const p = String(path);
      if (method === 'GET' && /^\/rest\/api\/3\/project\/[A-Z0-9_]+\/components$/.test(p) && !p.includes('/FPASS/')) return json(fake.components);
      if (method === 'GET' && /^\/rest\/api\/3\/project\/[A-Z0-9_]+\/versions$/.test(p) && fake.theirVersions.length) return json(fake.theirVersions);
      if (p === '/rest/api/3/search/jql' && /^project = "[A-Z0-9_]+"( AND id not in \([^)]*\))?$/.test(String(body.jql))) {
        const out = new Set((/not in \(([^)]*)\)/.exec(String(body.jql))?.[1] ?? '').split(',').map((x) => x.trim()));
        // Jira's search may answer with an empty page and the rest behind a token; the app may see what the person cannot
        if (fake.emptyFirstPage && !body.nextPageToken) return json({ issues: [], nextPageToken: 'more', isLast: false });
        const all = [...fake.issues.values()].filter((x) => !out.has(x.id) && (who === 'app' || !fake.appSees.includes(x.id)));
        return json({ issues: all.map((x) => ({ id: x.id, fields: { summary: x.summary, labels: x.labels } })), isLast: true });
      }
      if (p === '/rest/api/3/myself') return json({ accountId: 'acc-1', displayName: 'Dana' });
      if (p === '/rest/api/3/project' && method === 'POST' && [...fake.projects.values()].some((x) => x.name === body.name)) return json({ errors: { projectName: 'A project with that name already exists.' } }, 400);
      if (/^\/rest\/api\/3\/project\/FPDEMO\d$/.test(p) && method === 'GET') { const x = fake.projects.get(p.split('/').pop()!); return x ? json({ id: x.id, key: x.key }) : json({}, 404); }
      if (p.includes('permissions=DELETE_ISSUES')) return json({ permissions: { DELETE_ISSUES: { havePermission: fake.canDelete } } });
      if (p === '/rest/api/3/search/jql' && /^project = "[A-Z0-9_]+"( AND id not in \([^)]*\))?$/.test(String(body.jql))) {
        const not = new Set((/not in \(([^)]*)\)/.exec(String(body.jql))?.[1] ?? '').split(',').map((x) => x.trim()));
        return json({ issues: [...fake.issues.values()].filter((x) => !not.has(x.id)).map((x) => ({ id: x.id, fields: { summary: x.summary, labels: x.labels } })) });
      }
      if (method === 'GET' && /^\/rest\/api\/3\/issue\/\d+\?fields=project,labels$/.test(p)) {
        const x = fake.issues.get(p.split('/').pop()!.split('?')[0]);
        return x ? json({ fields: { project: { key: 'FPDEMO' }, labels: x.labels } }) : json({}, 404);
      }
      if (!fake.canDelete && who === 'user' && method === 'DELETE' && /^\/rest\/api\/3\/issue\/\d+/.test(p)) return json({ errorMessages: ['You do not have permission to delete issues in this project.'] }, 403);
      if (p === '/rest/api/3/project' && method === 'POST') { fake.projects.set(body.key, { id: '555', key: body.key, name: body.name }); return json({ id: '555', key: body.key }, 201); }
      if (p.startsWith('/rest/api/3/project/FPDEMO')) {
        if (method === 'DELETE' && !p.includes('/properties/')) { fake.projects.delete('FPDEMO'); return json({}, 204); }
        if (method === 'DELETE') return json({}, 204);
        if (!p.includes('/properties/') && !p.endsWith('/versions') && method === 'GET') return fake.projects.has('FPDEMO') ? json({ id: '555', key: 'FPDEMO', issueTypes: [{ id: '10', name: 'Task', subtask: false }] }) : json({}, 404);
      }
      if (p === '/rest/api/3/search/jql' && /labels is EMPTY OR labels != /.test(String(body.jql))) {
        return json({ issues: [...fake.issues.values()].filter((x) => !x.labels.includes('cg-sample')).map((x) => ({ id: x.id, key: x.key })) });
      }
      if (p === '/rest/api/3/search/jql' && /fixVersion = /.test(String(body.jql))) return json({ issues: [{ id: '9101', key: 'FPASS-9101' }, { id: '9102', key: 'FPASS-9102' }] });
      if (p.startsWith('/rest/api/3/mypermissions') && p.includes('EDIT_ISSUES')) return json({ permissions: { EDIT_ISSUES: { havePermission: fake.canEdit } } });
      if (p.startsWith('/rest/api/3/mypermissions')) {
        return json({ permissions: p.includes('projectKey=') ? { ADMINISTER_PROJECTS: { havePermission: fake.isProjectAdmin } } : { ADMINISTER: { havePermission: fake.isAdmin } } });
      }
      if (/^\/rest\/api\/3\/project\/[^/]+\/versions$/.test(p)) return json(fake.versions);
      if (p === '/rest/api/3/version' && method === 'POST') return json({ id: String(fake.nextId++) }, 201);
      if (/\/properties\//.test(p)) return json({}, 200);
      if (/\/transitions$/.test(p) && method === 'GET') return json({ transitions: [{ id: '31', to: { statusCategory: { key: 'done' } } }] });
      if (/\/transitions$/.test(p) && method === 'POST') return json({}, 204);
      if (method === 'POST' && /^\/rest\/api\/3\/version\/\d+\/removeAndSwap$/.test(p)) {
        if (fake.versionAuth && who === 'user') throw new Error('Authentication Required'); // seen live
        return json({}, 204);
      }
      if (/^\/rest\/api\/3\/project\/[^/]+$/.test(p)) return json({ id: '1', issueTypes: [{ id: '10', name: 'Task', subtask: false }] });
      if (p === '/rest/api/3/issue/bulk') {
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
      if (p === '/rest/api/3/issue' && method === 'POST') {
        const id = String(fake.nextId++);
        fake.issues.set(id, { id, key: `FPASS-${id}`, labels: body.fields.labels, summary: body.fields.summary });
        return json({ id, key: `FPASS-${id}` }, 201);
      }
      if (method === 'GET' && /^\/rest\/api\/3\/issue\/[^/]+\?fields=labels$/.test(p)) {
        const x = fake.issues.get(p.split('/').pop()!.split('?')[0]);
        return x ? json({ fields: { labels: x.labels } }) : json({}, 404);
      }
      if (p === '/rest/api/3/search/jql' && fake.searchLags) return json({ issues: [] });
      if (p === '/rest/api/3/search/jql') {
        const jql = String(body.jql);
        fake.jql.push(jql);
        const ids = [...jql.matchAll(/id in \(([^)]*)\)/g)].flatMap((m) => m[1].split(',').map((x) => x.trim()));
        const label = /labels = "([^"]+)"/.exec(jql)?.[1];
        let found = ids.length ? ids.map((i) => fake.issues.get(i)).filter((x): x is NonNullable<typeof x> => !!x) : [...fake.issues.values()];
        if (label) found = found.filter((x) => x.labels.includes(label));
        return json({ issues: found.map((x) => ({ id: x.id, key: x.key, fields: { summary: x.summary, labels: x.labels, fixVersions: ((x as { versions?: string[] }).versions ?? []).map((name) => ({ name })), versions: [] } })) });
      }
      if (p.startsWith('/rest/api/3/issue/') && method === 'DELETE') {
        const id = p.split('/').pop()!.split('?')[0];
        return fake.issues.delete(id) ? json({}, 204) : json({}, 404);
      }
      return json({ errorMessages: [`fake jira: ${method} ${p}`] }, 400);
    },
  });
  return { default: { asUser: () => requester('user'), asApp: () => requester('app') }, route, assumeTrustedRoute: (p: string) => p };
});

const load = async () => (await import(process.env.FP_SERVER ?? '../src/index.js')) as any;
const ctx = { extension: { project: { key: 'FPASS', id: '10202' } } };
const screen = async (name: string, payload: unknown = {}) => fake.defs[name]({ payload, context: ctx }) as Promise<any>;
const issue = (id: string, labels: string[], summary: string) => fake.issues.set(id, { id, key: `FPASS-${id}`, labels, summary });
const SAMPLE_SUMMARY = 'Login loop reported on 5.2 (001)';

beforeEach(() => {
  fake.canEdit = true;
  fake.jql.length = 0;
  fake.graph = { data: { pr: { edges: [] }, dep: { edges: [] } } }; fake.graphCalls.length = 0; fake.projects.clear();
  fake.searchLags = false;
  fake.refuse.length = 0; fake.refuseAlways = false; fake.bulkSizes.length = 0; fake.graphQueries.length = 0;
  fake.kv.clear(); fake.kvWrites.length = 0; fake.issues.clear(); fake.calls.length = 0;
  fake.isAdmin = true; fake.isProjectAdmin = true; fake.nextId = 1000;
  delete process.env.SELFTEST_SECRET;
});

const plan = (n = 3) => ({ versions: [{ name: '2.4.0' }], items: Array.from({ length: n }, (_, i) => ({ ref: `T-${i}`, summary: `Item ${i}`, version: '2.4.0', done: i % 2 === 0, tags: [] })) });

describe('rule 5: "Remove the starter data" removes only what the sample made', () => {
  it('a ledger that holds a work item without the sample label does not delete it', async () => {
    await load();
    issue('7001', ['bug'], 'Real work item');
    issue('7002', ['cg-sample'], 'Sample item');
    fake.kv.set('fp:FPASS:ledger', { app: 'first-pass', loadedAt: 'x', items: [{ kind: 'issue', id: '7001' }, { kind: 'issue', id: '7002' }] });
    await screen('removeSample');
    expect(fake.issues.has('7001')).toBe(true);
    expect(fake.issues.has('7002')).toBe(false);
  });
  it('a person\'s own answers stay when the sample did not set them up', async () => {
    await load();
    fake.kv.set('fp:FPASS:settings', { stores: ['apple'], version: '2.4.0' });
    fake.kv.set('fp:FPASS:answers', { 'apple.hasLogin': { value: true } });
    fake.kv.set('fp:FPASS:ledger', { app: 'first-pass', loadedAt: 'x', items: [] });
    await screen('removeSample');
    expect(fake.kv.get('fp:FPASS:answers')).toEqual({ 'apple.hasLogin': { value: true } });
    expect(fake.kv.get('fp:FPASS:ledger')).toBeUndefined();
  });
  it('the sample\'s own answers go with it', async () => {
    await load();
    fake.kv.set('fp:FPASS:ledger', { app: 'first-pass', loadedAt: 'x', items: [] });
    await screen('saveSample', { state: { settings: { stores: ['apple'], sample: true }, answers: { 'apple.hasLogin': { value: true } } } });
    await screen('removeSample');
    expect(fake.kv.get('fp:FPASS:answers')).toBeUndefined();
    expect(fake.kv.get('fp:FPASS:settings')).toBeUndefined();
  });
  it('a sample plan from a screen is checked: not too large, a version that exists', async () => {
    await load();
    expect((await screen('loadSample', { plan: plan(500) })).ok).toBe(false);
    expect((await screen('loadSample', { plan: { versions: [{ name: '1.0' }], items: [{ ref: 'a', summary: 'x', version: '9.9', done: false, tags: [] }] } })).ok).toBe(false);
    expect(fake.issues.size).toBe(0);
  });
  it('loading the sample makes labelled work items and a ledger of exactly those', async () => {
    await load();
    const r = await screen('loadSample', { plan: plan(4) });
    expect(r.ok).toBe(true);
    expect([...fake.issues.values()].every((i) => i.labels.includes('cg-sample'))).toBe(true);
    expect((fake.kv.get('fp:FPASS:ledger') as { items: { kind: string }[] }).items.filter((i) => i.kind === 'issue')).toHaveLength(4);
  });
});

describe('rule 1: the self test trigger', () => {
  const ev = (headers: Record<string, string[]> = {}, queryParameters: Record<string, string[]> = {}) => ({ headers, queryParameters });
  it('refuses without the secret, with a wrong one, and with one only in the address: no Jira call, no write', async () => {
    const m = await load();
    process.env.SELFTEST_SECRET = 'correct-horse';
    expect((await m.selftest(ev())).statusCode).toBe(403);
    expect((await m.selftest(ev({ 'x-selftest-key': ['wrong'] }))).statusCode).toBe(403);
    expect((await m.selftest(ev({}, { key: ['correct-horse'] }))).statusCode).toBe(403);
    expect(fake.calls).toHaveLength(0);
    expect(fake.kvWrites).toHaveLength(0);
  });
  it('refuses everything when the server has no secret set', async () => {
    const m = await load();
    expect((await m.selftest(ev({ 'x-selftest-key': [''] }))).statusCode).toBe(403);
  });
  it('with the secret in the header it runs in its own namespace and leaves a person\'s data alone', async () => {
    const m = await load();
    process.env.SELFTEST_SECRET = 'correct-horse';
    fake.kv.set('fp:FPASS:answers', { mine: { value: 1 } });
    issue('7001', ['bug'], 'Real work item');
    const r = await m.selftest(ev({ 'X-Selftest-Key': ['correct-horse'] }));
    expect(r.statusCode).toBe(200);
    expect(r.body).toContain('loadSample: ok');
    expect(r.body).toContain('removed 33, failed 0'); // the 2 versions and 31 work items it made, nothing else
    expect(fake.kv.get('fp:FPASS:answers')).toEqual({ mine: { value: 1 } });
    expect(fake.issues.has('7001')).toBe(true);
    expect(fake.kvWrites.filter((k) => k.startsWith('fp:') || k.startsWith('cg.sample'))).toEqual([]);
  });
  it('after it ran, a screen call still runs as the person', async () => {
    const m = await load();
    process.env.SELFTEST_SECRET = 'correct-horse';
    await m.selftest(ev({ 'x-selftest-key': ['correct-horse'] }));
    fake.calls.length = 0;
    await screen('getVersions');
    expect(fake.calls.length).toBeGreaterThan(0);
    expect(fake.calls.every((c) => c.who === 'user')).toBe(true);
  });
});

describe('rule 3: admin calls check the caller on the server', () => {
  it('a person who is not a project administrator cannot change which stores are checked', async () => {
    await load();
    fake.isAdmin = false; fake.isProjectAdmin = false;
    const r = await screen('save', { name: 'settings', value: { stores: ['apple', 'google', 'amazon'] } });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('administrator');
    expect(fake.kv.get('fp:FPASS:settings')).toBeUndefined();
  });
  it('but any person may pick the version on screen and tick a manual check', async () => {
    await load();
    fake.isAdmin = false; fake.isProjectAdmin = false;
    expect((await screen('save', { name: 'settings', value: { version: '2.4.0', manual: { 0: '2026-12-07' }, presentation: true } })).ok).toBe(true);
  });
  it('loading and removing the sample need a project administrator', async () => {
    await load();
    fake.isAdmin = false; fake.isProjectAdmin = false;
    expect((await screen('loadSample', { plan: plan() })).ok).toBe(false);
    fake.kv.set('fp:FPASS:ledger', { app: 'first-pass', loadedAt: 'x', items: [] });
    expect((await screen('removeSample')).ok).toBe(false);
    expect(fake.kv.get('fp:FPASS:ledger')).toBeDefined();
  });
  it('a project administrator can', async () => {
    await load();
    fake.isAdmin = false; fake.isProjectAdmin = true;
    expect((await screen('loadSample', { plan: plan() })).ok).toBe(true);
  });
});

describe('rule 2: screen reads run as the person', () => {
  it('versions and work items are read as the user', async () => {
    await load();
    await screen('getVersions').catch(() => null);
    await screen('getWorkItems');
    expect(fake.calls.length).toBeGreaterThan(0);
    expect(fake.calls.every((c) => c.who === 'user')).toBe(true);
  });
});

describe('the self test can be stripped from the production manifest', () => {
  it('removes the web trigger and its function', async () => {
    const { stripSelftest } = await import('../scripts/strip-selftest.mjs');
    const out = stripSelftest('modules:\n  webtrigger:\n    - key: selftest\n      function: selftest-fn\n  function:\n    - key: resolver\n      handler: index.handler\n    - key: selftest-fn\n      handler: index.selftest\n');
    expect(out).not.toContain('selftest');
    expect(out).toContain('index.handler');
  });
});

describe('"Remove the starter data" straight after a load, when the search has not caught up', () => {
  it('a labelled item the search does not return yet is still deleted; a real one stays', async () => {
    await load();
    fake.issues.set('9001', { id: '9001', key: 'FPASS-9001', labels: ['cg-sample'], summary: 'Just made' });
    fake.issues.set('9002', { id: '9002', key: 'FPASS-9002', labels: ['bug'], summary: 'Real work item' });
    const items = [{ kind: 'issue', id: '9001' }, { kind: 'issue', id: '9002' }, { kind: 'issue', id: '9003' }]; // 9003 is already gone
    fake.kv.set('fp:FPASS:ledger', { app: 'first-pass', loadedAt: 'x', items });
    
    fake.searchLags = true;
    const r = await screen('removeSample');
    expect(r.ok).toBe(true);
    expect(fake.issues.has('9001')).toBe(false);
    expect(fake.issues.has('9002')).toBe(true);
  });
});

describe('Create a starter project, for a site that has none', () => {
  it('only a site administrator may, and nothing is made otherwise', async () => {
    await load();
    fake.isAdmin = false;
    const r = await screen('createSampleProject');
    expect(r.ok).toBe(false);
    expect(fake.projects.size).toBe(0);
  });
  it('makes one project named after the app, marks it, and never makes a second', async () => {
    await load();
    const r = await screen('createSampleProject');
    expect(r).toMatchObject({ ok: true, key: 'FPDEMO', made: true });
    expect(fake.projects.get('FPDEMO')!.name).toBe('First Pass starter');
    expect((await screen('createSampleProject')).made).toBe(false);
  });
  it('leaves a project with that key that it did not make, and takes the next key and name', async () => {
    await load();
    fake.projects.set('FPDEMO', { id: '1', key: 'FPDEMO', name: 'Somebody else' });
    expect(await screen('createSampleProject')).toMatchObject({ ok: true, key: 'FPDEMO2', made: true });
    expect(fake.projects.get('FPDEMO')!.name).toBe('Somebody else');
  });
  it('a name that is taken moves to the next one', async () => {
    await load();
    fake.projects.set('ZZZ', { id: '2', key: 'ZZZ', name: 'First Pass starter' });
    expect(await screen('createSampleProject')).toMatchObject({ ok: true, key: 'FPDEMO2' });
  });
  it('Remove the starter data deletes the project it made, only when it holds nothing of a person', async () => {
    await load();
    await screen('createSampleProject');
    fake.kv.set('fp:FPDEMO:ledger', { app: 'first-pass', loadedAt: 'x', items: [] });
    issue('7100', ['bug'], 'A person made this in the starter project');
    ctx.extension.project.key = 'FPDEMO';
    const kept = await screen('removeSample');
    expect(kept.sampleProject).toBe('kept');
    expect(fake.projects.has('FPDEMO')).toBe(true);
    fake.issues.clear();
    fake.kv.set('fp:FPDEMO:ledger', { app: 'first-pass', loadedAt: 'x', items: [] });
    const gone = await screen('removeSample');
    expect(gone.sampleProject).toBe('removed');
    expect(fake.projects.has('FPDEMO')).toBe(false);
    ctx.extension.project.key = 'FPASS';
  });
});

describe('From the graph: pull requests and deployments of the version, as the person', () => {
  it('lists what is linked, and asks as the person with the work item ARI', async () => {
    await load();
    fake.graph = { data: { pr: { edges: [{ node: { title: 'Fix demo login', status: 'MERGED', url: 'https://x.invalid/pr/1' } }] }, dep: { edges: [{ node: { displayName: 'Deploy 42', state: 'SUCCESSFUL' } }] } } };
    const r = await screen('getLinked', { version: '2.4.0' });
    expect(r.ok).toBe(true);
    expect(r.checked).toBe(2);
    expect(r.linked[0]).toMatchObject({ key: 'FPASS-9101', prs: [{ title: 'Fix demo login', status: 'MERGED' }] });
    expect(r.couldNotRead).toBeNull();
    expect(fake.graphCalls.every((c) => c.startsWith('user ari:cloud:jira:'))).toBe(true);
    expect(fake.graphCalls[0]).toMatch(/:issue\/9101$/);
  });
  it('an empty answer says so: it can also be a missing permission', async () => {
    await load();
    const r = await screen('getLinked', { version: '2.4.0' });
    expect(r.linked).toEqual([]);
    expect(r.couldNotRead).toContain('missing permission');
  });
  it('a graph error is said, not thrown', async () => {
    await load();
    fake.graph = { errors: [{ message: 'not allowed' }] };
    const r = await screen('getLinked', { version: '2.4.0' });
    expect(r.ok).toBe(true);
    expect(r.couldNotRead).toContain('Could not read:');
    expect(r.couldNotRead).not.toContain('not allowed'); // the gateway's words never reach a person
  });
});

describe('loading and removing the sample never touches a team\'s own records', () => {
  const sample = { answers: { 'apple.hasLogin': { value: true, answeredAt: 's', by: 'sample' }, 'apple.demoLogin': { value: false, answeredAt: 's', by: 'sample' } }, rejections: [{ id: 's-1', store: 'apple', ruleId: 'A1' }], facts: { fileNames: ['x.ipa'] }, links: {}, settings: { stores: ['apple'], version: '2.4.0', manual: {}, sample: true }, notes: 'sample notes' };
  const own = () => {
    fake.kv.set('fp:FPASS:answers', { 'apple.hasLogin': { value: false, answeredAt: 'mine' } });
    fake.kv.set('fp:FPASS:rejections', [{ id: 'mine-1', store: 'google', ruleId: 'G1' }]);
    fake.kv.set('fp:FPASS:notes', 'my notes');
    fake.kv.set('fp:FPASS:settings', { stores: ['google'], version: '1.0', manual: {} });
    fake.kv.set('fp:FPASS:ledger', { app: 'first-pass', loadedAt: 'x', items: [] });
  };
  it('loading keeps what was there and writes down what it added', async () => {
    await load();
    own();
    expect((await screen('saveSample', { state: sample })).ok).toBe(true);
    expect((fake.kv.get('fp:FPASS:answers') as any)['apple.hasLogin'].answeredAt).toBe('mine');
    expect((fake.kv.get('fp:FPASS:rejections') as any[]).map((r) => r.id)).toEqual(['mine-1', 's-1']);
    expect(fake.kv.get('fp:FPASS:notes')).toBe('my notes');
  });
  it('removing takes out only what the sample added, and gives the settings back', async () => {
    await load();
    own();
    await screen('saveSample', { state: sample });
    fake.kv.set('fp:FPASS:rejections', [...(fake.kv.get('fp:FPASS:rejections') as any[]), { id: 'mine-2', store: 'apple', ruleId: 'A2' }]);
    expect((await screen('removeSample')).ok).toBe(true);
    expect((fake.kv.get('fp:FPASS:rejections') as any[]).map((r) => r.id)).toEqual(['mine-1', 'mine-2']);
    expect(Object.keys(fake.kv.get('fp:FPASS:answers') as object)).toEqual(['apple.hasLogin']);
    expect(fake.kv.get('fp:FPASS:notes')).toBe('my notes');
    expect(fake.kv.get('fp:FPASS:settings')).toEqual({ stores: ['google'], version: '1.0', manual: {} });
  });
  it('on a project with nothing, removal leaves nothing', async () => {
    await load();
    fake.kv.set('fp:FPASS:ledger', { app: 'first-pass', loadedAt: 'x', items: [] });
    await screen('saveSample', { state: sample });
    await screen('removeSample');
    expect(['answers', 'rejections', 'facts', 'settings', 'notes'].filter((n) => fake.kv.get(`fp:FPASS:${n}`) !== undefined)).toEqual([]);
  });
  it('a person who may only look cannot save a rejection from the screen', async () => {
    await load();
    fake.canEdit = false;
    const r = await screen('save', { name: 'rejections', value: [] });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('edit');
  });
});

describe('the project the sample made is deleted by its id, and a removal never ends in an error halfway', () => {
  const made = async () => {
    await load();
    await screen('createSampleProject');
    fake.kv.set('fp:FPDEMO:ledger', { app: 'first-pass', loadedAt: 'x', items: [] });
    ctx.extension.project.key = 'FPDEMO';
  };
  it('another project with the same key is left alone', async () => {
    await made();
    fake.kv.set('fp:sampleProject', { key: 'FPDEMO', id: '999' });
    const r = await screen('removeSample');
    expect(r.ok).toBe(true);
    expect(fake.projects.has('FPDEMO')).toBe(true);
    ctx.extension.project.key = 'FPASS';
  });
  it('a project administrator who is not a site administrator keeps the project and still gets the normal answer', async () => {
    await made();
    fake.isAdmin = false;
    const r = await screen('removeSample');
    expect(r).toMatchObject({ ok: true, sampleProject: 'kept-admin' });
    expect(fake.projects.has('FPDEMO')).toBe(true);
    ctx.extension.project.key = 'FPASS';
  });
});

describe('one click after "Create a starter project": the sample loads on arrival, once', () => {
  it('the first read of the new project says to load it; the second does not', async () => {
    await load();
    await screen('createSampleProject');
    ctx.extension.project.key = 'FPDEMO';
    expect((await screen('getState')).state.autoload).toBe(true);
    expect((await screen('getState')).state.autoload).toBeFalsy();
    ctx.extension.project.key = 'FPASS';
  });
});

// a retry waits between tries, so the timers are run by the test
const run = async <T>(p: Promise<T>): Promise<T> => { await vi.runAllTimersAsync(); return p; };
const sampleIssues = () => [...fake.issues.values()].filter((x) => x.labels.includes('cg-sample'));

describe('a refused bulk create', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout'] }); });
  afterEach(() => { vi.useRealTimers(); });
  const make = () => run(screen('loadSample', { plan: plan() }));

  it('says the reason of the work tracker, never "[object Object]", and the next click works', async () => {
    await load();
    fake.refuseAlways = true;
    const r = await make();
    expect(r.ok).toBe(false);
    expect(r.error).toContain("fixVersions: Version with name '8.1.0' is not found");
    expect(r.error).not.toContain('[object Object]');
    fake.refuseAlways = false;
    const again = await make();
    expect(again.error ?? '').not.toContain('already loaded');
  });
  it('tries again, so the first click works when the refusal passes', async () => {
    await load();
    fake.refuse.push('all');
    const r = await make();
    expect(sampleIssues()).toHaveLength(3);
    expect(r.error ?? '').not.toContain('refused');
  });
  it('sends only the refused one again, and each work item keeps its own place in the plan', async () => {
    await load();
    fake.refuse.push([0]);
    const r = await make();
    expect(fake.bulkSizes).toEqual([3, 1]);
    const keys = Object.entries((r.keyMap ?? {}) as Record<string, string>).map(([ref, key]) => [ref, [...fake.issues.values()].find((x) => x.key === key)!.summary]);
    expect(Object.fromEntries(keys)).toEqual({ 'T-0': 'Item 0', 'T-1': 'Item 1', 'T-2': 'Item 2' });
  });
});

describe('every GraphQL operation has a name the gateway accepts', () => {
  const ask = async () => screen('getLinked', { version: '2.4.0' });
  it('the query that is sent starts with an operation named midknight_...', async () => {
    await load();
    fake.issues.set('7', { id: '7', key: 'FPASS-7', labels: [], summary: 'x' });
    await ask();
    expect(fake.graphQueries.length).toBeGreaterThan(0);
    for (const q of fake.graphQueries) expect(q).toMatch(/^\s*query\s+midknight_[A-Za-z0-9]{4,80}\b/);
  });
  it('a refusal of the gateway is never printed to a person; the line is in plain words', async () => {
    await load();
    fake.issues.set('7', { id: '7', key: 'FPASS-7', labels: [], summary: 'x' });
    fake.graph = { errors: [{ message: 'You must set an operation name of the shape `[company]_[operation]`' }] };
    const r = await ask();
    expect(r.couldNotRead).toBe('Could not read: pull requests and deployments. The release checks do not depend on them.');
  });
});

describe('the server', () => {
  const search = () => fake.calls.filter((c) => c.path === '/rest/api/3/search/jql');
  it('reads the newest work items first, every page, and keeps every fix version', async () => {
    await load();
    fake.issues.set('1', { id: '1', key: 'FPASS-1', labels: [], summary: 'two versions', versions: ['2.3.0', '2.5.0'] } as never);
    const r = await screen('getWorkItems');
    expect(r.items[0]).toMatchObject({ key: 'FPASS-1', version: '2.3.0', versions: ['2.3.0', '2.5.0'] });
    expect(fake.jql.at(-1)).toContain('ORDER BY created DESC');
    expect(search().length).toBeGreaterThan(0);
  });
  it('a person who cannot edit work items changes no shared setting and no tick', async () => {
    await load();
    fake.canEdit = false;
    for (const value of [{ stores: ['apple'], version: '2.0.0', manual: {} }, { stores: ['apple'], version: '2.0.0', manual: { 0: '2026-12-08' } }]) {
      const r = await screen('save', { name: 'settings', value });
      expect(r.ok).toBe(false);
    }
    expect(fake.kv.get('fp:FPASS:settings')).toBeUndefined();
  });
  it('says whether the person may edit, so the screen does not try what will be refused', async () => {
    await load();
    expect((await screen('getState')).state.canEdit).toBe(true);
    fake.canEdit = false;
    expect((await screen('getState')).state.canEdit).toBe(false);
  });
  it('keeps the facts of a build and the notes for the version they belong to', async () => {
    await load();
    fake.kv.set('fp:FPASS:settings', { stores: ['apple'], version: '2.4.0', manual: {} });
    fake.kv.set('fp:FPASS:notes', 'old notes');
    await screen('save', { name: 'notes', value: 'notes of 2.5', version: '2.5.0' });
    expect(fake.kv.get('fp:FPASS:notes')).toEqual({ byVersion: { '2.4.0': 'old notes', '2.5.0': 'notes of 2.5' } });
    await screen('save', { name: 'facts', value: { fileNames: ['a.apk'] }, version: '2.5.0' });
    expect(fake.kv.get('fp:FPASS:facts')).toEqual({ byVersion: { '2.5.0': { fileNames: ['a.apk'] } } });
  });
});

describe('the sample belongs to its version', () => {
  it('keeps the sample build and notes under the version, and removes only those', async () => {
    await load();
    fake.kv.set('fp:FPASS:ledger', { app: 'first-pass', loadedAt: 'x', items: [] });
    await screen('saveSample', { state: { settings: { stores: ['apple'], version: '2.4.0', manual: {}, sample: true }, facts: { fileNames: ['s.ipa'] }, notes: 'sample notes' } });
    expect(fake.kv.get('fp:FPASS:facts')).toEqual({ byVersion: { '2.4.0': { fileNames: ['s.ipa'] } } });
    await screen('save', { name: 'notes', value: 'mine', version: '2.5.0' });
    await screen('removeSample');
    expect(fake.kv.get('fp:FPASS:facts')).toBeUndefined();
    expect(fake.kv.get('fp:FPASS:notes')).toEqual({ byVersion: { '2.5.0': 'mine' } });
  });
  it('tells the screen whether the person administers the project', async () => {
    await load();
    expect(typeof (await screen('getState')).state.canAdmin).toBe('boolean');
  });
});

describe('a person who may not delete single work items (seen live: the maker of a starter project cannot)', () => {
  afterEach(() => { fake.canDelete = true; });
  const at = (key: string) => ({ extension: { project: { key, id: '555' } } });
  const run = (name: string, key: string, payload: unknown = {}) => fake.defs[name]({ payload, context: at(key) }) as Promise<any>;
  const plan = { versions: [{ name: '2.4.0', released: false }], items: [{ ref: 'a', summary: 'one', version: '2.4.0' }] };
  it('removes the whole starter project when only the sample is in it', async () => {
    await load();
    await run('createSampleProject', 'FPDEMO');
    expect((await run('loadSample', 'FPDEMO', { plan })).ok).toBe(true);
    fake.canDelete = false;
    const r = await run('removeSample', 'FPDEMO');
    expect(r.error).toBeUndefined();
    expect(r.sampleProject).toBe('removed');
    expect(fake.projects.has('FPDEMO')).toBe(false);
    expect(fake.kv.get('fp:FPDEMO:ledger')).toBeUndefined();
  });
  it('does not put a sample where it could not take it out again', async () => {
    await load();
    fake.canDelete = false;
    expect((await run('loadSample', 'FPASS', { plan })).error).toContain('cannot delete work items');
  });
  it('says why Jira refused, and "Forget the starter data" takes it out of the app', async () => {
    await load();
    expect((await run('loadSample', 'FPASS', { plan })).ok).toBe(true);
    fake.canDelete = false;
    const r = await run('removeSample', 'FPASS');
    expect(r.failed.join(' ')).toContain('permission to delete');
    expect(r.hint).toContain('Forget the starter data');
    const f = await run('removeSample', 'FPASS', { forget: true });
    expect(f.ok).toBe(true);
    expect(fake.kv.get('fp:FPASS:ledger')).toBeUndefined();
    expect(fake.issues.size).toBeGreaterThan(0);
  });
});

describe('the panel reads and tags its own work item', () => {
  const panel = (name: string, payload: unknown, key = 'FPASS-7') => fake.defs[name]({ payload, context: { extension: { project: { key: 'FPASS', id: '10202' }, issue: { key } } } }) as Promise<any>;
  it('takes the key from where the panel is, never from the screen', async () => {
    await load();
    fake.calls.length = 0;
    await panel('setTag', { tag: 'ads', on: true, key: 'OTHER-1' });
    const put = fake.calls.find((c) => c.method === 'PUT')!;
    expect(put.path).toContain('/issue/FPASS-7');
    expect(put.who).toBe('user');
  });
  it('refuses a tag that is not in the list', async () => {
    await load();
    expect((await panel('setTag', { tag: 'anything', on: true })).ok).toBe(false);
  });
});

describe('a starter project that also holds something else (seen live)', () => {
  afterEach(() => { fake.canDelete = true; });
  it('removes only what the sample made, keeps the project and what is not its own', async () => {
    await load();
    const at = { extension: { project: { key: 'FPDEMO', id: '555' } } };
    const run = (name: string, payload: unknown = {}) => fake.defs[name]({ payload, context: at }) as Promise<any>;
    await run('createSampleProject');
    expect((await run('loadSample', { plan: { versions: [{ name: '2.4.0', released: false }], items: [{ ref: 'a', summary: 'one', version: '2.4.0' }] } })).ok).toBe(true);
    const remove = () => run('removeSample');
    fake.issues.set('9999', { id: '9999', key: 'X-9999', labels: ['cg-sample', 'sc-c01'], summary: 'theirs' });
    fake.canDelete = false;
    fake.calls.length = 0;
    const r = await remove();
    expect(r.error).toBeUndefined();
    expect(r.sampleProject).toBe('kept');
    expect([...fake.issues.keys()]).toEqual(['9999']);
    expect(fake.projects.has('FPDEMO')).toBe(true);
    expect(fake.calls.some((c) => c.who === 'app' && c.method === 'DELETE' && /\/issue\//.test(c.path))).toBe(true);
    expect(fake.calls.some((c) => c.method === 'DELETE' && /\/project\//.test(c.path) && !/properties/.test(c.path))).toBe(false);
  });
  it('deletes nothing as the app for a person who is no site administrator', async () => {
    await load();
    const at = { extension: { project: { key: 'FPDEMO', id: '555' } } };
    const run = (name: string, payload: unknown = {}) => fake.defs[name]({ payload, context: at }) as Promise<any>;
    await run('createSampleProject');
    expect((await run('loadSample', { plan: { versions: [{ name: '2.4.0', released: false }], items: [{ ref: 'a', summary: 'one', version: '2.4.0' }] } })).ok).toBe(true);
    const remove = () => run('removeSample');
    fake.issues.set('9999', { id: '9999', key: 'X-9999', labels: ['cg-sample', 'sc-c01'], summary: 'theirs' });
    fake.canDelete = false;
    fake.isAdmin = false;
    fake.calls.length = 0;
    await remove();
    expect(fake.calls.filter((c) => c.who === 'app' && c.method === 'DELETE')).toEqual([]);
  });
});

describe('a first version, for a project that has none', () => {
  it('is made by an administrator of the project, with a plain name', async () => {
    await load();
    fake.calls.length = 0;
    expect((await screen('createVersion', { name: '1.0.0' })).ok).toBe(true);
    expect(fake.calls.some((c) => c.who === 'user' && c.method === 'POST' && c.path === '/rest/api/3/version')).toBe(true);
    expect((await screen('createVersion', { name: '  ' })).ok).toBe(false);
    fake.isAdmin = false; fake.isProjectAdmin = false;
    expect((await screen('createVersion', { name: '2.0.0' })).ok).toBe(false);
  });
});

describe('a release that cannot be removed as the person (seen live: "Authentication Required")', () => {
  afterEach(() => { fake.canDelete = true; fake.versionAuth = false; });
  const at = { extension: { project: { key: 'FPDEMO', id: '555' } } };
  const run = (name: string, payload: unknown = {}) => fake.defs[name]({ payload, context: at }) as Promise<any>;
  it('is removed by the app in its own starter project, for an administrator', async () => {
    await load();
    await run('createSampleProject');
    expect((await run('loadSample', { plan: { versions: [{ name: '2.4.0', released: false }], items: [{ ref: 'a', summary: 'one', version: '2.4.0' }] } })).ok).toBe(true);
    const remove = () => run('removeSample');
    fake.issues.set('9999', { id: '9999', key: 'X-9999', labels: ['cg-sample', 'sc-c01'], summary: 'theirs' });
    fake.canDelete = false;
    fake.versionAuth = true;
    fake.calls.length = 0;
    const r = await remove();
    expect(r.error).toBeUndefined();
    expect(r.failed ?? []).toEqual([]);
    expect(fake.calls.some((c) => c.who === 'app' && c.method === 'POST' && /removeAndSwap$/.test(c.path))).toBe(true);
  });
});

describe('after a removal there is a way back to the starter data (seen live)', () => {
  const at = (key: string) => ({ extension: { project: { key, id: '555' } } });
  const run = (name: string, payload: unknown = {}) => fake.defs[name]({ payload, context: at('FPDEMO') }) as Promise<any>;
  it('loads into the starter project that is reused, and not on top of a loaded one', async () => {
    await load();
    expect(await run('createSampleProject')).toMatchObject({ made: true });
    fake.kv.delete('fp:FPDEMO:autoload');
    expect(await run('createSampleProject')).toMatchObject({ ok: true, made: false });
    expect(fake.kv.get('fp:FPDEMO:autoload')).toBe(true);
    fake.kv.delete('fp:FPDEMO:autoload');
    fake.kv.set('fp:FPDEMO:ledger', { app: 'first-pass', loadedAt: 'x', items: [] });
    await run('createSampleProject');
    expect(fake.kv.get('fp:FPDEMO:autoload')).toBeUndefined();
  });
  it('uses a release that is already there instead of failing on its name', async () => {
    await load();
    await run('createSampleProject');
    fake.versions = [{ id: '70', name: '2.4.0' }];
    fake.calls.length = 0;
    const r = await run('loadSample', { plan: { versions: [{ name: '2.3.0', released: true }, { name: '2.4.0', released: false }], items: [{ ref: 'a', summary: 'one', version: '2.4.0' }] } });
    expect(r.ok).toBe(true);
    expect(fake.calls.filter((c) => c.method === 'POST' && c.path === '/rest/api/3/version')).toHaveLength(1);
    expect(r.ledger.items.filter((i: any) => i.kind === 'version')).toHaveLength(1);
    fake.versions = [];
  });
});

describe('loading again is a fresh sample, whatever an earlier one left (seen live)', () => {
  const at = { extension: { project: { key: 'FPDEMO', id: '555' } } };
  const run = (name: string, payload: unknown = {}) => fake.defs[name]({ payload, context: at }) as Promise<any>;
  const OLD = '2026-01-01T00:00:00.000Z';
  const NEW = '2026-12-08T00:00:00.000Z';
  const sample = {
    answers: { 'google.dataFormAnalytics': { value: false, answeredAt: NEW, by: 'sample' }, 'apple.hasLogin': { value: true, answeredAt: NEW, by: 'sample' } },
    rejections: [{ id: 'rej-1', reviewerWords: 'the camera', fixItem: 'FPDEMO-90' }],
    facts: { fileNames: ['pocket-garden-2.4.0.ipa', 'pocket-garden-2.4.0.apk'], ios: { faults: true } },
    notes: '- ads (FPDEMO-91)',
    settings: { version: '2.4.0', stores: ['apple', 'google'] },
  };
  const leftovers = () => {
    fake.kv.set('fp:FPDEMO:answers', { 'google.dataFormAnalytics': { value: false, answeredAt: OLD, by: 'sample' }, 'apple.hasLogin': { value: false, answeredAt: OLD } });
    fake.kv.set('fp:FPDEMO:rejections', [{ id: 'rej-1', reviewerWords: 'the camera', fixItem: 'FPDEMO-4' }]);
    fake.kv.set('fp:FPDEMO:facts', { byVersion: { '2.4.0': { fileNames: ['pocket-garden-2.4.0.apk', 'pocket-garden-2.4.0-clean.ipa'], ios: { clean: true } } } });
    fake.kv.set('fp:FPDEMO:notes', { byVersion: { '2.4.0': '- ads (FPDEMO-5)' } });
  };
  const loadIt = async () => {
    await load();
    fake.kv.set('fp:FPDEMO:ledger', { app: 'first-pass', loadedAt: 'x', items: [] });
    expect((await run('saveSample', { state: sample })).ok).toBe(true);
  };
  it('replaces what a sample wrote before, and keeps what a person answered', async () => {
    leftovers();
    await loadIt();
    const answers = fake.kv.get('fp:FPDEMO:answers') as any;
    expect(answers['google.dataFormAnalytics'].answeredAt).toBe(NEW);
    expect(answers['apple.hasLogin']).toEqual({ value: false, answeredAt: OLD });
    expect((fake.kv.get('fp:FPDEMO:rejections') as any[])).toEqual(sample.rejections);
    expect((fake.kv.get('fp:FPDEMO:facts') as any).byVersion['2.4.0'].ios).toEqual({ faults: true });
    expect((fake.kv.get('fp:FPDEMO:notes') as any).byVersion['2.4.0']).toBe('- ads (FPDEMO-91)');
  });
  it('takes the bundled build with it when the sample is removed, also after the clean one was read', async () => {
    await loadIt();
    fake.kv.set('fp:FPDEMO:facts', { byVersion: { '2.4.0': { fileNames: ['pocket-garden-2.4.0-clean.ipa'] } } });
    await run('removeSample', { forget: true });
    expect(fake.kv.get('fp:FPDEMO:facts')).toBeUndefined();
    expect(fake.kv.get('fp:FPDEMO:answers')).toBeUndefined();
  });
  it('keeps a build of the person\'s own', async () => {
    await loadIt();
    fake.kv.set('fp:FPDEMO:facts', { byVersion: { '2.4.0': { fileNames: ['our-app.ipa'] } } });
    await run('removeSample', { forget: true });
    expect((fake.kv.get('fp:FPDEMO:facts') as any).byVersion['2.4.0'].fileNames).toEqual(['our-app.ipa']);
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
    const at = { extension: { project: { key: 'FPDEMO', id: '555' } } };
    const run = (name: string, payload: unknown = {}) => fake.defs[name]({ payload, context: at }) as Promise<any>;
    await run('createSampleProject');
    expect((await run('loadSample', { plan: { versions: [{ name: '2.4.0', released: false }], items: [{ ref: 'a', summary: 'one', version: '2.4.0' }] } })).ok).toBe(true);
    const remove = () => run('removeSample');
    add();
    fake.calls.length = 0;
    const r = await remove();
    expect(r.error).toBeUndefined();
    expect(fake.calls.filter((c) => c.method === 'DELETE' && /^\/rest\/api\/3\/project\/FPDEMO(\?|$)/.test(c.path))).toEqual([]);
    expect(fake.projects.has('FPDEMO')).toBe(true);
  });
});
