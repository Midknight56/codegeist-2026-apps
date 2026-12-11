// Security tests of the server side (docs/BUILD.md "Security rules"), with Forge replaced by small fakes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildTable, cellKey } from '@cg/engine-fair-count';

const fake = vi.hoisted(() => ({
  countPages: null as any[] | null, issueFields: null as any,
  canDelete: true,
  emptyFirstPage: false, appSees: [] as string[], components: [] as { id: string; name: string }[], theirVersions: [] as { id: string; name: string }[],
  versionAuth: false,
  canBrowse: true,
  kv: new Map<string, unknown>(),
  graph: {} as any,
  graphCalls: [] as string[],
  canEdit: true,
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
    requestTeamworkGraph: async (q: string) => { fake.graphQueries.push(q); fake.graphCalls.push(who); return { ok: true, status: 200, json: async () => fake.graph }; },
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
      if (p.startsWith('/rest/api/3/mypermissions') && p.includes('EDIT_ISSUES')) return json({ permissions: { EDIT_ISSUES: { havePermission: fake.canEdit } } });
      if (p.includes('permissions=BROWSE_PROJECTS')) return json({ permissions: { BROWSE_PROJECTS: { havePermission: fake.canBrowse } } });
      if (p === '/rest/api/3/myself') return json({ accountId: 'acc-1', displayName: 'Dana' });
      if (p.includes('permissions=DELETE_ISSUES')) return json({ permissions: { DELETE_ISSUES: { havePermission: fake.canDelete } } });
      if (p === '/rest/api/3/search/jql' && /^project = "[A-Z0-9_]+"( AND id not in \([^)]*\))?$/.test(String(body.jql))) {
        const not = new Set((/not in \(([^)]*)\)/.exec(String(body.jql))?.[1] ?? '').split(',').map((x) => x.trim()));
        return json({ issues: [...fake.issues.values()].filter((x) => !not.has(x.id)).map((x) => ({ id: x.id, fields: { summary: x.summary, labels: x.labels } })) });
      }
      if (method === 'GET' && /^\/rest\/api\/3\/issue\/\d+\?fields=project,labels$/.test(p)) {
        const x = fake.issues.get(p.split('/').pop()!.split('?')[0]);
        return x ? json({ fields: { project: { key: 'FCDEMO' }, labels: x.labels } }) : json({}, 404);
      }
      if (!fake.canDelete && who === 'user' && method === 'DELETE' && /^\/rest\/api\/3\/issue\/\d+/.test(p)) return json({ errorMessages: ['You do not have permission to delete issues in this project.'] }, 403);
      if (p === '/rest/api/3/search/jql' && fake.countPages && /created >= -/.test(String(body.jql))) {
        const at = Number(body.nextPageToken ?? 0);
        return json({ issues: fake.countPages[at] ?? [], nextPageToken: at + 1 < fake.countPages.length ? String(at + 1) : undefined });
      }
      if (fake.issueFields && method === 'GET' && /^\/rest\/api\/3\/issue\/[A-Z]+-\d+\?fields=/.test(p)) return json({ id: '1', fields: fake.issueFields });
      if (p === '/rest/api/3/project' && method === 'POST') { fake.projects.set(body.key, { id: '555', key: body.key, name: body.name }); return json({ id: '555', key: body.key }, 201); }
      if (/^\/rest\/api\/3\/project\/FCDEMO\d?$/.test(p)) {
        const k = p.split('/').pop()!;
        if (method === 'DELETE') { fake.projects.delete(k); return json({}, 204); }
        return fake.projects.has(k) ? json({ id: fake.projects.get(k)!.id, key: k, issueTypes: [{ id: '10', name: 'Task', subtask: false }] }) : json({}, 404);
      }
      if (p.startsWith('/rest/api/3/project/FCDEMO?enableUndo')) { fake.projects.delete('FCDEMO'); return json({}, 204); }
      if (p.startsWith('/rest/api/3/project/FPASS/components')) return json([{ name: 'Sign in', lead: { displayName: 'Priya Raman' } }]);
      if (p === '/rest/api/3/search/jql' && /labels is EMPTY OR labels != /.test(String(body.jql))) return json({ issues: [...fake.issues.values()].filter((x) => !x.labels.includes('cg-sample')) });
      if (p === '/rest/api/3/search/jql' && /fixVersion = /.test(String(body.jql))) return json({ issues: [{ id: '9101', key: 'FPASS-9101', fields: { components: [{ name: 'Sign in' }] } }] });
      if (p.startsWith('/rest/api/3/mypermissions')) {
        return json({ permissions: p.includes('projectKey=') ? { ADMINISTER_PROJECTS: { havePermission: fake.isProjectAdmin } } : { ADMINISTER: { havePermission: fake.isAdmin } } });
      }
      if (/^\/rest\/api\/3\/project\/[^/]+\/versions$/.test(p)) return json([]);
      if (p === '/rest/api/3/version' && method === 'POST') return json({ id: String(fake.nextId++) }, 201);
      if (p === '/rest/api/3/component' && method === 'POST') return json({ id: '8800', name: body.name }, 201);
      if (p === '/rest/api/3/component/8800' && method === 'DELETE') return json({}, 204);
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
        const ids = [...jql.matchAll(/id in \(([^)]*)\)/g)].flatMap((m) => m[1].split(',').map((x) => x.trim()));
        const label = /labels = "([^"]+)"/.exec(jql)?.[1];
        let found = ids.length ? ids.map((i) => fake.issues.get(i)).filter((x): x is NonNullable<typeof x> => !!x) : [...fake.issues.values()];
        if (label) found = found.filter((x) => x.labels.includes(label));
        return json({ issues: found.map((x) => ({ id: x.id, key: x.key, fields: { summary: x.summary, labels: x.labels, fixVersions: [], versions: [] } })) });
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

const load = async () => (await import(process.env.FC_SERVER ?? '../server/index')) as any;
const ctx = { extension: { project: { key: 'FPASS', id: '10202' } } };
const screen = async (name: string, payload: unknown = {}) => fake.defs[name]({ payload, context: ctx }) as Promise<any>;
const issue = (id: string, labels: string[], summary: string) => fake.issues.set(id, { id, key: `FPASS-${id}`, labels, summary });
const SAMPLE_SUMMARY = 'Login loop reported on 5.2 (001)';

beforeEach(() => {
  fake.graph = { data: { dep: { edges: [] } } }; fake.graphCalls.length = 0; fake.canEdit = true; fake.projects.clear();
  fake.searchLags = false;
  fake.refuse.length = 0; fake.refuseAlways = false; fake.bulkSizes.length = 0; fake.graphQueries.length = 0; fake.countPages = null; fake.issueFields = null;
  fake.kv.clear(); fake.kvWrites.length = 0; fake.issues.clear(); fake.calls.length = 0;
  fake.isAdmin = true; fake.isProjectAdmin = true; fake.nextId = 1000;
  delete process.env.SELFCHECK_SECRET;
});

describe('rule 5: "Remove the starter data" removes only what the sample made', () => {
  it('a work item opened for a signal never enters the removal ledger', async () => {
    await load();
    await screen('createSignalItem', { cell: 'a', summary: 'Look at it', description: 'x' });
    expect(fake.kv.get('fc:FPASS:ledger')).toBeUndefined();
  });
  it('a ledger that holds a work item without the sample label does not delete it', async () => {
    await load();
    issue('7001', ['bug'], 'Real work item');
    issue('7002', ['cg-sample', 'kind-login-loop'], SAMPLE_SUMMARY);
    fake.kv.set('fc:FPASS:ledger', { app: 'fair-count', loadedAt: 'x', items: [{ kind: 'issue', id: '7001' }, { kind: 'issue', id: '7002' }] });
    for (let i = 0; i < 3; i++) if ((await screen('removeStep')).done) break;
    expect(fake.issues.has('7001')).toBe(true);
    expect(fake.issues.has('7002')).toBe(false);
  });
  it('the sweep deletes a work item that has the sample label and the shape of a sample summary, and nothing else', async () => {
    await load();
    issue('8001', ['cg-sample', 'kind-login-loop'], SAMPLE_SUMMARY); // a cut off call made it
    issue('8002', ['cg-sample'], 'A person put the label on this by hand'); // not the shape
    fake.kv.set('fc:FPASS:ledger', { app: 'fair-count', loadedAt: 'x', items: [] });
    for (let i = 0; i < 4; i++) if ((await screen('removeStep')).done) break;
    expect(fake.issues.has('8001')).toBe(false);
    expect(fake.issues.has('8002')).toBe(true);
  });
  it('a person\'s settings stay, and the counts that came from the sample go', async () => {
    await load();
    fake.kv.set('fc:FPASS:settings', { floor: 5, windowDays: 30, source: 'jira', started: true });
    fake.kv.set('fc:FPASS:table', { read: 424 });
    fake.kv.set('fc:FPASS:book', { '5.2␟login loop': { state: 'new' } });
    fake.kv.set('fc:FPASS:ledger', { app: 'fair-count', loadedAt: 'x', items: [] });
    fake.kv.set('cg.sample:FPASS', { app: 'fair-count', loadedAt: 'x' });
    const r = await screen('removeStep');
    expect(r.done).toBe(true);
    expect(fake.kv.get('fc:FPASS:settings')).toEqual({ floor: 5, windowDays: 30, source: 'jira', started: true });
    expect(fake.kv.get('fc:FPASS:table')).toBeUndefined();
    expect(fake.kv.get('fc:FPASS:book')).toBeUndefined();
  });
});

describe('rule 1: the self check trigger', () => {
  const ev = (headers: Record<string, string[]> = {}, queryParameters: Record<string, string[]> = {}) => ({ headers, queryParameters });
  it('refuses without the secret, with a wrong one, and with one only in the address: no Jira call, no write', async () => {
    const m = await load();
    process.env.SELFCHECK_SECRET = 'correct-horse';
    expect((await m.selfcheck(ev())).statusCode).toBe(403);
    expect((await m.selfcheck(ev({ 'x-selfcheck-key': ['wrong'] }))).statusCode).toBe(403);
    expect((await m.selfcheck(ev({}, { key: ['correct-horse'], phase: ['write'] }))).statusCode).toBe(403);
    expect(fake.calls).toHaveLength(0);
    expect(fake.kvWrites).toHaveLength(0);
  });
  it('refuses everything when the server has no secret set', async () => {
    const m = await load();
    expect((await m.selfcheck(ev({ 'x-selfcheck-key': [''] }))).statusCode).toBe(403);
  });
  it('with the secret in the header the write phase runs in its own namespace and leaves a person\'s data alone', async () => {
    const m = await load();
    process.env.SELFCHECK_SECRET = 'correct-horse';
    fake.kv.set('fc:FPASS:settings', { floor: 5 });
    issue('7001', ['bug'], 'Real work item');
    const r = await m.selfcheck(ev({ 'X-Selfcheck-Key': ['correct-horse'] }, { phase: ['write'] }));
    expect(r.statusCode).toBe(200);
    expect(r.body).toContain('424 of 424');
    expect(fake.kv.get('fc:FPASS:settings')).toEqual({ floor: 5 });
    expect(fake.issues.has('7001')).toBe(true);
    expect(fake.kvWrites.filter((k) => k.startsWith('fc:') || k.startsWith('cg.sample'))).toEqual([]);
  });
  it('after it ran, a screen call still runs as the person', async () => {
    const m = await load();
    process.env.SELFCHECK_SECRET = 'correct-horse';
    await m.selfcheck(ev({ 'x-selfcheck-key': ['correct-horse'] }, { phase: ['write'] }));
    fake.calls.length = 0;
    await screen('createSignalItem', { cell: 'z', summary: 'S', description: 'D' });
    expect(fake.calls.length).toBeGreaterThan(0);
    expect(fake.calls.every((c) => c.who === 'user')).toBe(true);
  });
});

describe('rule 3: admin calls check the caller on the server', () => {
  it('a person who is not a project administrator cannot change what is counted', async () => {
    await load();
    fake.isAdmin = false; fake.isProjectAdmin = false;
    const r = await screen('save', { name: 'settings', value: { floor: 1, windowDays: 9999 } });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('administrator');
    expect(fake.kv.get('fc:FPASS:settings')).toBeUndefined();
  });
  it('but any person may change the kind on screen, and the view', async () => {
    await load();
    fake.isAdmin = false; fake.isProjectAdmin = false;
    expect((await screen('save', { name: 'settings', value: { kind: 'login loop', presentation: true } })).ok).toBe(true);
  });
  it('but not whether the project shows the built in data or has started: that is how it is set up for everyone', async () => {
    await load();
    fake.isAdmin = false; fake.isProjectAdmin = false;
    expect((await screen('save', { name: 'settings', value: { source: 'sample' } })).ok).toBe(false);
    expect((await screen('save', { name: 'settings', value: { started: false } })).ok).toBe(false);
  });
  it('whether a ticket with several releases counts once is for an administrator too', async () => {
    await load();
    fake.isAdmin = false; fake.isProjectAdmin = false;
    expect((await screen('save', { name: 'settings', value: { earliest: true } })).ok).toBe(false);
    fake.isProjectAdmin = true;
    expect((await screen('save', { name: 'settings', value: { earliest: true } })).ok).toBe(true);
  });
  it('a project administrator can change what is counted', async () => {
    await load();
    fake.isAdmin = false; fake.isProjectAdmin = true;
    expect((await screen('save', { name: 'settings', value: { floor: 5 } })).ok).toBe(true);
  });
  it('writing and removing the sample need a project administrator', async () => {
    await load();
    fake.isAdmin = false; fake.isProjectAdmin = false;
    expect((await screen('sampleStep')).ok).toBe(false);
    fake.kv.set('fc:FPASS:ledger', { app: 'fair-count', loadedAt: 'x', items: [] });
    expect((await screen('removeStep')).ok).toBe(false);
    expect(fake.kv.get('fc:FPASS:ledger')).toBeDefined();
    expect(fake.issues.size).toBe(0);
  });
  it('a screen cannot save the count table', async () => {
    await load();
    const r = await screen('save', { name: 'table', value: { table: { rows: ['forged'] } } });
    expect(r.ok).toBe(false);
    expect(fake.kv.get('fc:FPASS:table')).toBeUndefined();
  });
});

describe('rule 2: the count is read as the person', () => {
  it('count runs as the user', async () => {
    await load();
    issue('9001', ['kind-login-loop'], 'x');
    await screen('count');
    expect(fake.calls.length).toBeGreaterThan(0);
    expect(fake.calls.every((c) => c.who === 'user')).toBe(true);
  });
});

describe('the self check can be stripped from the production manifest', () => {
  it('removes the web trigger and its function', async () => {
    const { stripSelftest } = await import('../scripts/strip-selftest.mjs');
    const out = stripSelftest('modules:\n  webtrigger:\n    - key: selfcheck\n      function: selfcheck-fn\n  function:\n    - key: resolver\n      handler: index.handler\n    - key: selfcheck-fn\n      handler: index.selfcheck\n');
    expect(out).not.toContain('selfcheck');
    expect(out).toContain('index.handler');
  });
});

describe('"Remove the starter data" straight after a load, when the search has not caught up', () => {
  it('a labelled item the search does not return yet is still deleted; a real one stays', async () => {
    await load();
    fake.issues.set('9001', { id: '9001', key: 'FPASS-9001', labels: ['cg-sample'], summary: 'Just made' });
    fake.issues.set('9002', { id: '9002', key: 'FPASS-9002', labels: ['bug'], summary: 'Real work item' });
    const items = [{ kind: 'issue', id: '9001' }, { kind: 'issue', id: '9002' }, { kind: 'issue', id: '9003' }]; // 9003 is already gone
    fake.kv.set('fc:FPASS:ledger', { app: 'fair-count', loadedAt: 'x', items });
    
    fake.searchLags = true;
    const r = await screen('removeStep');
    expect(r.ok).toBe(true);
    expect(fake.issues.has('9001')).toBe(false);
    expect(fake.issues.has('9002')).toBe(true);
  });
});

describe('phase B: an empty site, the book, and who owns a cell', () => {
  it('only an administrator makes the project; it is named without "sample"; never a second one', async () => {
    await load();
    fake.isProjectAdmin = false; fake.isAdmin = false;
    expect((await screen('createSampleProject')).ok).toBe(false);
    fake.isAdmin = true;
    expect(await screen('createSampleProject')).toMatchObject({ ok: true, key: 'FCDEMO', made: true });
    expect(fake.projects.get('FCDEMO')!.name).toBe('Fair Count starter');
    expect((await screen('createSampleProject')).made).toBe(false);
  });
  it('a person who may only look cannot change the signal book', async () => {
    await load();
    fake.canEdit = false;
    const r = await screen('save', { name: 'book', value: {} });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('edit');
  });
  it('removal keeps the signals a person made and removes the starter project it made, by id', async () => {
    await load();
    await screen('createSampleProject');
    ctx.extension.project.key = 'FCDEMO';
    fake.kv.set('fc:FCDEMO:ledger', { app: 'fair-count', loadedAt: 'x', items: [] });
    fake.kv.set('fc:FCDEMO:book', { '5.2␟login loop': { state: 'new' }, '7.0␟crash': { state: 'dismissed' } });
    const r = await screen('removeStep');
    expect(r.ok).toBe(true);
    expect(r.done).toBe(true);
    expect(Object.keys(fake.kv.get('fc:FCDEMO:book') as object)).toEqual(['7.0␟crash']);
    expect(r.sampleProject).toBe('removed');
    expect(fake.projects.has('FCDEMO')).toBe(false);
    ctx.extension.project.key = 'FPASS';
  });
  it('who owns a cell: deployments from the graph as the person, else the component lead with the reason', async () => {
    await load();
    fake.graph = { data: { dep: { edges: [{ node: { displayName: 'Release 5.2 rollout', state: 'SUCCESSFUL' } }] } } };
    const a = await screen('getOwners', { release: '5.2', kind: 'login loop' });
    expect(a).toMatchObject({ ok: true, deployments: ['Release 5.2 rollout'], couldNotRead: null });
    expect(fake.graphCalls.every((c) => c === 'user')).toBe(true);
    fake.graph = { data: { dep: { edges: [] } } };
    const b = await screen('getOwners', { release: '5.2', kind: 'login loop' });
    expect(b).toMatchObject({ deployments: [], leads: ['Priya Raman (Sign in)'] });
    expect(b.couldNotRead).toContain('graph');
  });
});

describe('the shared count and the signal book', () => {
  it('a person who may only look counts for themselves and does not replace the shared count', async () => {
    await load();
    fake.kv.set('fc:FPASS:table', { table: { rows: ['x'], cols: ['y'], counts: {}, used: 0, leftOut: { noRow: 0, noCol: 0 } }, countedAt: 'the editor' });
    fake.canEdit = false;
    const r = await screen('count');
    expect(r.ok).toBe(true);
    expect(r.counted.shared).toBe(false);
    expect((fake.kv.get('fc:FPASS:table') as any).countedAt).toBe('the editor');
  });
  it('the unsorted work item keys are given only to a person who may edit', async () => {
    await load();
    fake.kv.set('fc:FPASS:table', { table: { rows: [], cols: [], counts: {} }, countedAt: 'x', unsorted: ['FPASS-1'] });
    fake.canEdit = false;
    expect((await screen('getState')).state.table.unsorted).toEqual([]);
    fake.canEdit = true;
    expect((await screen('getState')).state.table.unsorted).toEqual(['FPASS-1']);
  });
  it('a screen cannot put a work item into the book; the server writes it when it makes one', async () => {
    await load();
    const r = await screen('save', { name: 'book', value: { '5.2␟login loop': { state: 'known', workItem: 'HR-5' } } });
    expect(r.ok).toBe(true);
    expect((fake.kv.get('fc:FPASS:book') as any)['5.2␟login loop'].workItem).toBeUndefined();
  });
  it('a person who is not an administrator can switch the view on a fresh project', async () => {
    await load();
    fake.isProjectAdmin = false; fake.isAdmin = false;
    const r = await screen('save', { name: 'settings', value: { row: { kind: 'fixVersion' }, col: { kind: 'label', prefix: 'kind-' }, windowDays: 90, floor: 3, presentation: true } });
    expect(r.ok).toBe(true);
  });
});

describe('one click after "Create a starter project": the sample loads on arrival, once', () => {
  it('the first read of the new project says to load it; the second does not', async () => {
    await load();
    await screen('createSampleProject');
    ctx.extension.project.key = 'FCDEMO';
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
  const step = () => run(screen('sampleStep'));
  const listed = () => (fake.kv.get('fc:FPASS:ledger') as any).items.filter((i: any) => i.kind === 'issue').length;

  it('says the reason of the work tracker, never "[object Object]"', async () => {
    await load();
    fake.refuseAlways = true;
    const r = await step();
    expect(r.ok).toBe(false);
    expect(r.error).toContain("fixVersions: Version with name '8.1.0' is not found");
    expect(r.error).not.toContain('[object Object]');
  });
  it('the next click after a part was refused makes the missing lines, none twice', async () => {
    await load();
    fake.refuse.push([], 'all', [], [], 'all', 'all', 'all');
    expect((await step()).ok).toBe(false);
    expect(await step()).toMatchObject({ ok: true });
    const titles = sampleIssues().map((x) => x.summary);
    expect(new Set(titles).size).toBe(titles.length);
    expect(listed()).toBe(titles.length);
  });
  it('tries again, so the first click works when the refusal passes', async () => {
    await load();
    fake.refuse.push('all', 'all');
    expect(await step()).toMatchObject({ ok: true, made: 60 });
    expect(sampleIssues()).toHaveLength(60);
  });
  it('every work item that was made is on the list for removal, also when another part is refused', async () => {
    await load();
    fake.refuse.push([], 'all', [], [], 'all', 'all', 'all', 'all');
    const r = await step();
    expect(r.ok).toBe(false);
    expect(listed()).toBe(sampleIssues().length);
    expect(listed()).toBeGreaterThan(0);
  });
});

describe('every GraphQL operation has a name the gateway accepts', () => {
  const ask = async () => screen('getOwners', { release: '5.2', kind: 'login loop' });
  const seed = () => { fake.issues.set('7', { id: '7', key: 'FPASS-7', labels: ['kind-login-loop'], summary: 'x' }); };
  it('the query that is sent starts with an operation named midknight_...', async () => {
    await load(); seed();
    await ask();
    expect(fake.graphQueries.length).toBeGreaterThan(0);
    for (const q of fake.graphQueries) expect(q).toMatch(/^\s*query\s+midknight_[A-Za-z0-9]{4,80}\b/);
  });
  it('a refusal of the gateway is never printed to a person; the line is in plain words', async () => {
    await load(); seed();
    fake.graph = { errors: [{ message: 'You must set an operation name of the shape `[company]_[operation]`' }] };
    const r = await ask();
    expect(r.couldNotRead).toBe('Could not read: deployments. The app shows the component leads instead.');
  });
});

describe('a person who may not delete single work items (seen live: the maker of a starter project cannot)', () => {
  afterEach(() => { fake.canDelete = true; });
  const at = (key: string) => ({ extension: { project: { key, id: '555' } } });
  const run = (name: string, key: string, payload: unknown = {}) => fake.defs[name]({ payload, context: at(key) }) as Promise<any>;
  it('removes the whole starter project when only the sample is in it', async () => {
    await load();
    await run('createSampleProject', 'FCDEMO');
    expect((await run('sampleStep', 'FCDEMO')).error).toBeUndefined();
    fake.canDelete = false;
    const r = await run('removeStep', 'FCDEMO');
    expect(r.error).toBeUndefined();
    expect(r).toMatchObject({ done: true, sampleProject: 'removed' });
    expect(fake.projects.has('FCDEMO')).toBe(false);
  });
  it('does not put a sample where it could not take it out again', async () => {
    await load();
    fake.canDelete = false;
    expect((await run('sampleStep', 'FPASS')).error).toContain('cannot delete work items');
  });
  it('says why Jira refused, and "Forget the starter data" takes it out of the app', async () => {
    await load();
    expect((await run('sampleStep', 'FPASS')).ok).toBe(true);
    fake.canDelete = false;
    const r = await run('removeStep', 'FPASS');
    expect(r.error ?? r.hint).toContain('Forget the starter data');
    const f = await run('removeStep', 'FPASS', { forget: true });
    expect(f).toMatchObject({ ok: true, done: true });
    expect(fake.kv.get('fc:FPASS:ledger')).toBeUndefined();
    expect(fake.issues.size).toBeGreaterThan(0);
  });
});

describe('what is counted', () => {
  const t = (key: string, name: string, level: number, labels: string[] = ['kind-loop']) => ({ id: key, key, fields: { fixVersions: [{ name: '5.2' }], labels, issuetype: { name, hierarchyLevel: level } } });
  it('leaves out epics, sub tasks and its own signal items, and can count chosen types only', async () => {
    await load();
    fake.countPages = [[t('A-1', 'Bug', 0), t('A-2', 'Epic', 1), t('A-3', 'Sub-task', -1), t('A-4', 'Task', 0), t('A-5', 'Bug', 0, ['kind-loop', 'fair-count-signal'])]];
    const all = await screen('count');
    expect(all.counted.read).toBe(2);
    expect(all.counted.types).toEqual(['Bug', 'Task']);
    fake.kv.set('fc:FPASS:settings', { types: 'bug' });
    fake.countPages = [[t('A-1', 'Bug', 0), t('A-4', 'Task', 0)]];
    expect((await screen('count')).counted.read).toBe(1);
  });
  it('says so when there is more than it read', async () => {
    await load();
    fake.countPages = Array.from({ length: 260 }, (_, i) => [t(`B-${i}`, 'Bug', 0)]);
    expect((await screen('count')).counted.capped).toBe(true);
  });
  it('the panel shows the cells of the work item it is on', async () => {
    await load();
    fake.kv.set('fc:FPASS:table', { table: { rows: ['5.2', '5.1'], cols: ['loop'], counts: { '5.2': { loop: 19 }, '5.1': { loop: 1 } }, rowTotals: { '5.2': 40, '5.1': 60 }, colTotals: { loop: 20 }, used: 100, leftOut: { noRow: 0, noCol: 0 } }, row: { kind: 'fixVersion' }, col: { kind: 'label', prefix: 'kind-' }, countedAt: '2026-12-08T00:00:00Z' });
    fake.issueFields = { fixVersions: [{ name: '5.2' }], labels: ['kind-loop'] };
    const p = await fake.defs.getPanel({ payload: {}, context: { extension: { project: { key: 'FPASS', id: '1' }, issue: { key: 'FPASS-9' } } } });
    expect(p.cells).toHaveLength(1);
    expect(p.cells[0]).toMatchObject({ row: '5.2', col: 'loop', a: 19 });
  });
});

describe('the dashboard gadget', () => {
  const table = { rows: ['5.1', '5.2'], cols: ['loop', 'other'], counts: {} as Record<string, number>, rowTotals: {} as Record<string, number>, colTotals: {}, used: 0, leftOut: { noRow: 0, noCol: 0 } };
  const stored = () => {
    const tk = (r: string, c: string, n: number) => Array.from({ length: n }, (_, i) => ({ key: `X-${r}-${c}-${i}`, rows: [r], cols: [c] }));
    return buildTable([...tk('5.2', 'loop', 19), ...tk('5.2', 'other', 45), ...tk('5.1', 'loop', 20), ...tk('5.1', 'other', 280)]);
  };
  const ask = (payload: unknown) => fake.defs.getGadget({ payload, context: { accountId: 'acc-1', extension: { type: 'jira:dashboardGadget' } } });

  beforeEach(() => { fake.canBrowse = true; fake.kv.set('fc:ABC:table', { table: stored(), countedAt: '2026-12-01T10:00:00.000Z' }); fake.kv.set('fc:ABC:settings', { source: 'jira', floor: 3 }); });

  it('lists what is above its fair share in the chosen project', async () => {
    const r = await ask({ projectKey: 'ABC' });
    expect(r.cells.map((c: any) => `${c.col} in ${c.row}`)).toContain('loop in 5.2');
    expect(r.countedAt).toBe('2026-12-01T10:00:00.000Z');
  });
  it('shows nothing of a project the person cannot see', async () => {
    fake.canBrowse = false;
    const r = await ask({ projectKey: 'ABC' });
    expect(r.cells).toEqual([]);
    expect(r.reason).toContain('cannot see');
  });
  it('asks for a project when none is chosen', async () => {
    expect((await ask({})).reason).toContain('pick one');
  });
});

describe('the server', () => {
  it('a work item opened about the starter data belongs to it, so it is removed with it', async () => {
    await load();
    fake.kv.set('fc:FPASS:ledger', { app: 'fair-count', loadedAt: 'x', items: [] });
    await screen('createSignalItem', { cell: cellKey('5.2', 'login loop'), summary: 'Look at it', description: 'x' });
    expect((fake.kv.get('fc:FPASS:ledger') as any).items).toHaveLength(1);
    expect([...fake.issues.values()].at(-1)!.labels).toContain('cg-sample');
  });
  it('a hot cell of the starter view opens its one work item with no ticket written, and the starter data owns it', async () => {
    await load();
    expect(fake.kv.get('fc:FPASS:ledger')).toBeUndefined();
    const r = await screen('createSignalItem', { cell: cellKey('5.2', 'login loop'), summary: 'Look at login loop in 5.2', description: 'x', sample: true });
    expect(r.ok).toBe(true);
    expect([...fake.issues.values()].at(-1)!.labels).toContain('cg-sample');
    const led = fake.kv.get('fc:FPASS:ledger') as any;
    expect(led.items).toHaveLength(1);
    expect(led.items[0].kind).toBe('issue');
  });
  it('a screen that does not say it shows the starter view gets no starter label on a work item without a ledger', async () => {
    await load();
    await screen('createSignalItem', { cell: cellKey('5.2', 'login loop'), summary: 'S', description: 'x' });
    expect([...fake.issues.values()].at(-1)!.labels).not.toContain('cg-sample');
    expect(fake.kv.get('fc:FPASS:ledger')).toBeUndefined();
  });
  it('writes one component with a lead for the login tickets, and removes it again', async () => {
    await load();
    await screen('sampleStep');
    const led = fake.kv.get('fc:FPASS:ledger') as any;
    expect(led.items.filter((i: any) => i.kind === 'component')).toHaveLength(1);
    await screen('removeStep');
    expect(fake.calls.some((c) => c.method === 'DELETE' && c.path.startsWith('/rest/api/3/component/8800'))).toBe(true);
  });
  it('keeps the ratios of earlier counts', async () => {
    await load();
    const tk = (v: string, k: string, n: number) => Array.from({ length: n }, (_, i) => ({ id: `${v}${k}${i}`, key: `FPASS-${v}${k}${i}`, fields: { fixVersions: [{ name: v }], labels: [`kind-${k}`], issuetype: { name: 'Bug' } } }));
    fake.countPages = [[...tk('5.2', 'loop', 19), ...tk('5.2', 'x', 45), ...tk('5.1', 'loop', 20), ...tk('5.1', 'x', 280)]];
    await screen('count');
    await screen('count');
    fake.countPages = null;
    const saved = fake.kv.get('fc:FPASS:table') as any;
    expect(saved.history).toHaveLength(1);
    expect(saved.history[0].ratios[cellKey('5.2', 'loop')]).toBeCloseTo(4.45, 1);
  });
});

describe('a starter project that also holds something else (seen live)', () => {
  afterEach(() => { fake.canDelete = true; });
  it('removes only what the sample made, keeps the project and what is not its own', async () => {
    await load();
    const at = { extension: { project: { key: 'FCDEMO', id: '555' } } };
    const run = (name: string, payload: unknown = {}) => fake.defs[name]({ payload, context: at }) as Promise<any>;
    await run('createSampleProject');
    expect((await run('sampleStep')).error).toBeUndefined();
    const remove = async () => { let r: any; for (let i = 0; i < 6; i++) { r = await run('removeStep'); if (r.done || r.failed?.length || !r.ok) break; } return r; };
    fake.issues.set('9999', { id: '9999', key: 'X-9999', labels: ['cg-sample', 'sc-c01'], summary: 'theirs' });
    fake.canDelete = false;
    fake.calls.length = 0;
    const r = await remove();
    expect(r.error).toBeUndefined();
    expect(r.sampleProject).toBe('kept');
    expect([...fake.issues.keys()]).toEqual(['9999']);
    expect(fake.projects.has('FCDEMO')).toBe(true);
    expect(fake.calls.some((c) => c.who === 'app' && c.method === 'DELETE' && /\/issue\//.test(c.path))).toBe(true);
    expect(fake.calls.some((c) => c.method === 'DELETE' && /\/project\//.test(c.path) && !/properties/.test(c.path))).toBe(false);
  });
  it('deletes nothing as the app for a person who is no site administrator', async () => {
    await load();
    const at = { extension: { project: { key: 'FCDEMO', id: '555' } } };
    const run = (name: string, payload: unknown = {}) => fake.defs[name]({ payload, context: at }) as Promise<any>;
    await run('createSampleProject');
    expect((await run('sampleStep')).error).toBeUndefined();
    const remove = async () => { let r: any; for (let i = 0; i < 6; i++) { r = await run('removeStep'); if (r.done || r.failed?.length || !r.ok) break; } return r; };
    fake.issues.set('9999', { id: '9999', key: 'X-9999', labels: ['cg-sample', 'sc-c01'], summary: 'theirs' });
    fake.canDelete = false;
    fake.isAdmin = false;
    fake.calls.length = 0;
    await remove();
    expect(fake.calls.filter((c) => c.who === 'app' && c.method === 'DELETE')).toEqual([]);
  });
});

describe('a release that cannot be removed as the person (seen live: "Authentication Required")', () => {
  afterEach(() => { fake.canDelete = true; fake.versionAuth = false; });
  const at = { extension: { project: { key: 'FCDEMO', id: '555' } } };
  const run = (name: string, payload: unknown = {}) => fake.defs[name]({ payload, context: at }) as Promise<any>;
  it('is removed by the app in its own starter project, for an administrator', async () => {
    await load();
    await run('createSampleProject');
    expect((await run('sampleStep')).error).toBeUndefined();
    const remove = async () => { let r: any; for (let i = 0; i < 6; i++) { r = await run('removeStep'); if (r.done || r.failed?.length || !r.ok) break; } return r; };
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
  const at = { extension: { project: { key: 'FCDEMO', id: '555' } } };
  const run = (name: string) => fake.defs[name]({ payload: {}, context: at }) as Promise<any>;
  it('shows the starter data again when the starter project is reused', async () => {
    await load();
    await run('createSampleProject');
    fake.kv.delete('fc:FCDEMO:autoload');
    expect(await run('createSampleProject')).toMatchObject({ ok: true, made: false });
    expect(fake.kv.get('fc:FCDEMO:autoload')).toBe(true);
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
    const at = { extension: { project: { key: 'FCDEMO', id: '555' } } };
    const run = (name: string, payload: unknown = {}) => fake.defs[name]({ payload, context: at }) as Promise<any>;
    await run('createSampleProject');
    expect((await run('sampleStep')).error).toBeUndefined();
    const remove = async () => { let r: any; for (let i = 0; i < 6; i++) { r = await run('removeStep'); if (r.done || r.failed?.length || !r.ok) break; } return r; };
    add();
    fake.calls.length = 0;
    const r = await remove();
    expect(r.error).toBeUndefined();
    expect(fake.calls.filter((c) => c.method === 'DELETE' && /^\/rest\/api\/3\/project\/FCDEMO(\?|$)/.test(c.path))).toEqual([]);
    expect(fake.projects.has('FCDEMO')).toBe(true);
  });
});
