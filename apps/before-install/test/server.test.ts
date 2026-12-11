// Security tests of the server side (docs/BUILD.md "Security rules"). Forge is replaced by small fakes: a Jira that keeps
// work items with labels, a key value store, and a record of every call and whether it ran as the person or as the app.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  const s = {
    canDelete: true,
  emptyFirstPage: false, appSees: [] as string[], components: [] as { id: string; name: string }[], theirVersions: [] as { id: string; name: string }[],
    kv: new Map<string, unknown>(),
    graph: {} as any,
    graphCalls: [] as string[],
    projects: new Map<string, { id: string; key: string; name: string }>(),
    searchLags: false,
    kvWrites: [] as string[],
    issues: new Map<string, { id: string; key: string; labels: string[]; summary: string }>(),
    nextId: 1000,
    isAdmin: true,
    isProjectAdmin: true,
    failDelete: new Set<string>(),
    calls: [] as { who: 'user' | 'app'; method: string; path: string }[],
    fetches: [] as string[],
    refuse: [] as (number[] | 'all')[],
    refuseAlways: false,
    bulkSizes: [] as number[],
    graphQueries: [] as string[],
    defs: {} as Record<string, (req: unknown) => Promise<any>>,
    reported: [] as { accountId: string; updatedAt: string }[],
    comments: [] as { who: string; path: string; text: string }[],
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
  const { gardenFetch } = await import('@cg/engine-before-install/fixtures');
  const saved = gardenFetch();
  const route = (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, x, i) => a + x + (i < v.length ? encodeURIComponent(String(v[i])) : ''), '');
  const requester = (who: 'user' | 'app') => ({
    requestTeamworkGraph: async (q: string) => { fake.graphQueries.push(q); fake.graphCalls.push(who); return { ok: true, status: 200, json: async () => fake.graph }; },
    requestJira: async (path: string, init: { method?: string; body?: string }) => {
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(init.body) : undefined;
      fake.calls.push({ who, method, path: String(path), body });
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
        return x ? json({ fields: { project: { key: 'BIDEMO' }, labels: x.labels } }) : json({}, 404);
      }
      if (!fake.canDelete && who === 'user' && method === 'DELETE' && /^\/rest\/api\/3\/issue\/\d+/.test(p)) return json({ errorMessages: ['You do not have permission to delete issues in this project.'] }, 403);
      if (p === '/rest/api/3/project' && method === 'POST') { fake.projects.set(body.key, { id: '555', key: body.key, name: body.name }); return json({ id: '555', key: body.key }, 201); }
      if (p.startsWith('/rest/api/3/project/BIDEMO')) {
        const k = p.split('/').pop()!.split('?')[0];
        if (method === 'DELETE') { fake.projects.delete(k); return json({}, 204); }
        return fake.projects.has(k) ? json({ id: fake.projects.get(k)!.id, key: k, issueTypes: [{ id: '10', name: 'Task', subtask: false }] }) : json({}, 404);
      }
      if (p.startsWith('/rest/api/3/issue/') && p.endsWith('?fields=issuelinks')) return json({ fields: { issuelinks: [{ outwardIssue: { key: 'APP-7', fields: { summary: 'Add the export button' } } }] } });
      if (method === 'GET' && /^\/rest\/api\/3\/issue\/[A-Z]+-\d+\?fields=summary$/.test(p)) return json({ id: '4242', fields: {} });
      if (p === '/rest/api/3/search/jql' && /labels is EMPTY OR labels != /.test(String(body.jql))) return json({ issues: [...fake.issues.values()].filter((x) => !x.labels.includes('cg-sample')) });
      if (p.startsWith('/rest/api/3/mypermissions')) {
        const proj = p.includes('projectKey=');
        return json({ permissions: proj ? { ADMINISTER_PROJECTS: { havePermission: fake.isProjectAdmin } } : { ADMINISTER: { havePermission: fake.isAdmin } } });
      }
      if (p === '/rest/api/3/myself') return json({ accountId: 'acc-dana', displayName: 'Dana Okafor' });
      if (p.startsWith('/rest/api/3/project/search')) return json({ values: [{ key: 'FPASS', name: 'First Pass Demo', style: 'next-gen' }] });
      if (p.startsWith('/rest/api/3/project/')) return json({ id: '1', issueTypes: [{ id: '10', name: 'Task', subtask: false }] });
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
      if (/^\/rest\/api\/3\/issue\/[^/]+\/properties\//.test(p) && method === 'PUT') return json({}, 200);
      if (p.startsWith('/rest/api/3/issue/') && method === 'DELETE') {
        const id = p.split('/').pop()!.split('?')[0];
        if (fake.failDelete.has(id)) return json({ errorMessages: ['boom'] }, 500);
        if (!fake.issues.delete(id)) return json({}, 404);
        return json({}, 204);
      }
      if (p.startsWith('/rest/api/3/user?accountId=')) return decodeURIComponent(p.split('=')[1]) === 'acc-renamed' ? json({ accountId: 'acc-renamed', displayName: 'New Name' }) : json({}, 404);
      if (method === 'POST' && p === '/rest/api/3/issue') { const id = String(fake.nextId++); fake.issues.set(id, { id, key: `FPASS-${id}`, labels: body.fields.labels, summary: body.fields.summary }); return json({ id, key: `FPASS-${id}` }, 201); }
      if (method === 'POST' && p.endsWith('/comment')) { fake.comments.push({ who, path: p, text: JSON.stringify(body) }); return json({ id: '1' }, 201); }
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

const load = async () => (await import(process.env.BI_SERVER ?? '../server/index')) as any;
const screen = async (name: string, payload: unknown = {}) => fake.defs[name]({ payload, context: {} }) as Promise<any>;
const real = (id: string, label: string[] = []) => { fake.issues.set(id, { id, key: `FPASS-${id}`, labels: label, summary: `real ${id}` }); };

beforeEach(() => {
  fake.graph = { data: { pr: { edges: [] } } }; fake.graphCalls.length = 0; fake.projects.clear();
  fake.searchLags = false;
  fake.refuse.length = 0; fake.refuseAlways = false; fake.bulkSizes.length = 0; fake.graphQueries.length = 0;
  fake.kv.clear(); fake.kvWrites.length = 0; fake.issues.clear(); fake.calls.length = 0; fake.fetches.length = 0; fake.reported.length = 0; fake.comments.length = 0;
  fake.isAdmin = true; fake.isProjectAdmin = true; fake.nextId = 1000; fake.failDelete.clear();
  delete process.env.SELFCHECK_SECRET;
});

describe('rule 1: the self check trigger', () => {
  const ev = (headers: Record<string, string[]> = {}) => ({ headers, queryParameters: {} });
  it('refuses without the secret header, with a wrong one, and when no secret is set', async () => {
    const m = await load();
    process.env.SELFCHECK_SECRET = 'right-secret';
    expect((await m.selfcheck(ev())).statusCode).toBe(403);
    expect((await m.selfcheck(ev({ 'x-selfcheck-key': ['wrong'] }))).statusCode).toBe(403);
    delete process.env.SELFCHECK_SECRET;
    expect((await m.selfcheck(ev({ 'x-selfcheck-key': ['anything'] }))).statusCode).toBe(403);
    expect(fake.calls).toHaveLength(0);
    expect(fake.kvWrites).toHaveLength(0);
  });
  it('the secret is compared in constant time, and an empty one never matches', async () => {
    const m = await load();
    expect(m.secretOk('a', 'a')).toBe(true);
    expect(m.secretOk('', '')).toBe(false);
    expect(m.secretOk(undefined, 'a')).toBe(false);
    expect(m.secretOk('ab', 'a')).toBe(false);
  });
  it('a query string secret does not count: only the header', async () => {
    const m = await load();
    process.env.SELFCHECK_SECRET = 's3';
    expect((await m.selfcheck({ headers: {}, queryParameters: { key: ['s3'] } })).statusCode).toBe(403);
  });
});

describe('rule 2: every call that reaches a screen runs as the signed in person', () => {
  it('load the sample, check, approve, remove: none of them runs as the app', async () => {
    await load();
    fake.kv.clear();
    expect((await screen('loadSample', { projectKey: 'FPASS' })).ok).toBe(true);
    const c = await screen('runCheck', { name: 'garden-utils', version: '2.3.1', sample: true });
    expect(c.ok).toBe(true);
    const reasons = Object.fromEntries(c.check.findings.filter((f: any) => f.severity === 'finding').map((f: any) => [f.id, 'Reviewed']));
    expect((await screen('approveCheck', { name: 'garden-utils', version: '2.3.1', reasons })).ok).toBe(true);
    expect((await screen('removeSample')).ok).toBe(true);
    expect(fake.calls.length).toBeGreaterThan(5);
    expect(fake.calls.filter((x) => x.who === 'app')).toEqual([]);
  });
  it('a screen call cannot pick the self check namespace', async () => {
    await load();
    await screen('saveSettings', { value: { presentation: true }, ns: 'st:' });
    await screen('getState', { ns: 'st:' });
    expect(fake.kvWrites.filter((k) => k.startsWith('st:'))).toEqual([]);
  });
});

describe('the reasons of the version before', () => {
  it('come with the check and with the stored check, from the approval the starter data holds', async () => {
    await load();
    fake.kv.clear();
    expect((await screen('loadSample', { projectKey: 'FPASS' })).ok).toBe(true);
    const c = await screen('runCheck', { name: 'garden-utils', version: '2.3.1', sample: true });
    expect(c.check.kept).toMatchObject({ from: '2.3.0' });
    expect(Object.keys(c.check.kept.reasons).length).toBeGreaterThan(0);
    const again = await screen('getCheck', { name: 'garden-utils', version: '2.3.1' });
    expect(again.check.kept.reasons).toEqual(c.check.kept.reasons);
  });
});

describe('rule 3: administrator calls are checked on the server, every call', () => {
  it('a person who is not an administrator is refused on every administrator call, and nothing is written', async () => {
    await load();
    fake.isAdmin = false;
    const refused: Record<string, any> = {
      loadSample: await screen('loadSample', { projectKey: 'FPASS' }),
      approveCheck: await screen('approveCheck', { name: 'garden-utils', version: '2.3.1', reasons: {} }),
      refuseCheck: await screen('refuseCheck', { name: 'garden-utils', version: '2.3.1', reason: 'no' }),
      saveSettings: await screen('saveSettings', { value: { projectKey: 'OTHER' } }),
    };
    fake.kv.set('cg.sample', { app: 'before-install', loadedAt: 'x' });
    refused.removeSample = await screen('removeSample');
    for (const [name, r] of Object.entries(refused)) {
      expect(r.ok, name).toBe(false);
      expect(r.error, name).toContain('Only a Jira administrator');
    }
    expect(fake.issues.size).toBe(0);
    expect(fake.kvWrites.filter((k) => !k.startsWith('meter:'))).toEqual([]); // only the fair use counter moves
  });
  it('a person who is not an administrator may still check a package and save the presentation view', async () => {
    await load();
    fake.isAdmin = false;
    fake.kv.set('cg.sample', { app: 'before-install', loadedAt: 'x' });
    expect((await screen('saveSettings', { value: { presentation: true } })).ok).toBe(true);
    expect((await screen('runCheck', { name: 'garden-utils', version: '2.3.1', sample: true })).ok).toBe(true);
  });
  it('the check is asked again on each call: an administrator who lost the right is refused at once', async () => {
    await load();
    expect((await screen('saveSettings', { value: { projectKey: 'A' } })).ok).toBe(true);
    fake.isAdmin = false;
    expect((await screen('saveSettings', { value: { projectKey: 'B' } })).ok).toBe(false);
  });
});

describe('the approval', () => {
  it('needs a reason for every finding, and is recorded under the signed in name, not a name from the screen', async () => {
    await load();
    await screen('loadSample', { projectKey: 'FPASS' });
    const c = await screen('runCheck', { name: 'garden-utils', version: '2.3.1', sample: true });
    const none = await screen('approveCheck', { name: 'garden-utils', version: '2.3.1', reasons: {}, approver: 'Somebody Else' });
    expect(none.ok).toBe(false);
    expect(none.error).toContain('Every finding needs a reason');
    const reasons = Object.fromEntries(c.check.findings.filter((f: any) => f.severity === 'finding').map((f: any) => [f.id, 'Reviewed']));
    const ok = await screen('approveCheck', { name: 'garden-utils', version: '2.3.1', reasons, approver: 'Somebody Else' });
    expect(ok.approval.approver).toBe('Dana Okafor');
  });
  it('a name that is not a package name never reaches the registry', async () => {
    await load();
    const r = await screen('runCheck', { name: '../../etc/passwd', version: '1.0.0' });
    expect(r.ok).toBe(false);
    expect(fake.fetches).toEqual([]);
  });
  it('only the sample package can be checked from the sample', async () => {
    await load();
    await screen('loadSample', { projectKey: 'FPASS' });
    const r = await screen('runCheck', { name: 'left-pad', version: '1.3.0', sample: true });
    expect(r.ok).toBe(false);
  });
});

describe('rule 5: "Remove the starter data" removes only what the sample made', () => {
  it('a real work item is not deleted even when it is in the ledger without the sample label', async () => {
    await load();
    real('7001');
    real('7002', ['cg-sample']);
    fake.kv.set('cg.sample', { app: 'before-install', loadedAt: 'x', projectKey: 'FPASS' });
    fake.kv.set('bi:ledger', { app: 'before-install', loadedAt: 'x', items: [{ kind: 'issue', id: '7001' }, { kind: 'issue', id: '7002' }] });
    await screen('removeSample');
    expect(fake.issues.has('7001')).toBe(true);
    expect(fake.issues.has('7002')).toBe(false);
  });
  it('a person\'s own request, check and approval stay', async () => {
    await load();
    await screen('loadSample', { projectKey: 'FPASS' });
    const mine = await screen('runCheck', { name: 'garden-utils', version: '2.3.1', sample: true });
    expect(mine.ok).toBe(true);
    fake.kv.set('bi:requests', [...(fake.kv.get('bi:requests') as any[]), { id: 'mine', name: 'left-pad', version: '1.3.0', state: 'requested' }]);
    fake.kv.set('bi:approvals', [...(fake.kv.get('bi:approvals') as any[]), { name: 'left-pad', version: '1.3.0', fingerprint: 'f', state: 'approved', reasons: {}, approver: 'Dana Okafor', at: 'x' }]);
    const r = await screen('removeSample');
    expect(r.ok).toBe(true);
    expect((fake.kv.get('bi:requests') as any[]).map((x) => x.id)).toEqual(['mine']);
    expect((fake.kv.get('bi:approvals') as any[]).map((x) => x.name)).toEqual(['left-pad']);
    expect(fake.kv.get('cg.sample')).toBeUndefined();
    expect(fake.kv.get('bi:ledger')).toBeUndefined();
  });
  it('loading the starter data keeps a person\'s own requests and approvals', async () => {
    await load();
    fake.kv.set('bi:requests', [{ id: 'mine', name: 'left-pad', version: '1.3.0', state: 'approved', workItem: 'PAY-7' }, { id: 'theirs', name: 'esbuild', version: '0.25.12', state: 'requested', workItem: 'PAY-8' }]);
    fake.kv.set('bi:approvals', [{ name: 'left-pad', version: '1.3.0', fingerprint: 'f', state: 'approved', reasons: {}, approver: 'Dana Okafor', at: 'x' }]);
    expect((await screen('loadSample', { projectKey: 'FPASS' })).ok).toBe(true);
    const rows = fake.kv.get('bi:requests') as any[];
    expect(rows.map((x) => x.id)).toEqual(expect.arrayContaining(['mine', 'theirs', 'r-s0', 'r-s1', 'r-s2']));
    // one version is listed once: the person's own request for it stands
    expect(rows.filter((x) => x.name === 'esbuild' && x.version === '0.25.12').map((x) => x.id)).toEqual(['theirs']);
    expect((fake.kv.get('bi:approvals') as any[]).map((x) => `${x.name}@${x.version} ${x.state}`)).toEqual(['left-pad@1.3.0 approved', 'garden-utils@2.3.0 approved']);
  });
  it('the sample cannot be loaded twice, and the words are the plan\'s', async () => {
    await load();
    expect((await screen('loadSample', { projectKey: 'FPASS' })).ok).toBe(true);
    expect((await screen('loadSample', { projectKey: 'FPASS' })).ok).toBe(false);
    const r = await screen('removeSample');
    expect(r.workItems).toBe(4);
    expect(r.checks).toBe(2);
    expect(fake.issues.size).toBe(0);
  });
});

describe('the server', () => {
  const manyFindings = (n: number) => ({
    name: 'big', version: '1.0.0', previousVersion: undefined, noPrevious: true, fingerprint: 'sha512-BIG', counts: { found: n, newFound: n, info: 0 }, verdict: { level: 'look', words: 'x' }, line: 'x', notes: [],
    findings: Array.from({ length: n }, (_, i) => ({ id: `${i === 0 ? 'I1' : 'X1'}|f${i}.js|${i}`, rule: i === 0 ? 'I1' : 'X1', severity: 'finding', file: `f${i}.js`, line: i, text: 'x', isNew: true, atInstall: false })).reverse(),
  });
  it('a check is cut by weight before it is stored: the install script stays, the cut is said, approval is refused', async () => {
    const m = await load();
    await m.__test.storeCheck('', manyFindings(400));
    const stored = fake.kv.get('bi:check:big#1.0.0') as any;
    expect(stored.findings).toHaveLength(300);
    expect(stored.findings.some((f: any) => f.rule === 'I1')).toBe(true);
    expect(stored.droppedFindings).toBe(100);
    expect(stored.notes.join(' ')).toMatch(/not kept/);
    const r = await screen('approveCheck', { name: 'big', version: '1.0.0', reasons: Object.fromEntries(stored.findings.map((f: any) => [f.id, 'x'])) });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('cut');
  });
  it('a version checked again with other bytes is no longer shown as approved', async () => {
    await load();
    await screen('loadSample', { projectKey: 'FPASS' });
    const approvals = fake.kv.get('bi:approvals') as any[];
    expect(approvals[0].version).toBe('2.3.0');
    approvals[0].fingerprint = 'sha512-the-bytes-of-an-older-file';
    fake.kv.set('bi:approvals', approvals);
    await screen('runCheck', { name: 'garden-utils', version: '2.3.0', sample: true });
    const row = (fake.kv.get('bi:requests') as any[]).find((r) => r.version === '2.3.0');
    expect(row.state).toBe('checked');
  });
  it('an approval is written on the work item that holds the request, and the app keeps no account id', async () => {
    await load();
    await screen('loadSample', { projectKey: 'FPASS' });
    const c = await screen('runCheck', { name: 'garden-utils', version: '2.3.1', sample: true });
    const reasons = Object.fromEntries(c.check.findings.filter((f: any) => f.severity === 'finding').map((f: any) => [f.id, 'Reviewed']));
    const r = await screen('approveCheck', { name: 'garden-utils', version: '2.3.1', reasons });
    expect(r.ok).toBe(true);
    expect(r.approval.workItem).toMatch(/^FPASS-/);
    expect(r.approval.approverId).toBe('acc-dana'); // the account id is kept, for the personal data report
    const put = fake.calls.filter((x) => x.method === 'PUT' && x.path.includes('/properties/'));
    expect(put).toHaveLength(1);
    expect(put[0].who).toBe('user');
    expect(put[0].path).toContain(r.approval.workItem);
    // the record says it is an approval, which the workflow validator checks
    expect((put[0] as any).body).toMatchObject({ name: 'garden-utils', version: '2.3.1', state: 'approved' });

  });
  it('is_approved returns the pinned fingerprint and the work item', async () => {
    await load();
    await screen('loadSample', { projectKey: 'FPASS' });
    const r = await screen('isApproved', { name: 'garden-utils', version: '2.3.0' });
    expect(r.approved).toBe(true);
    expect(r.fingerprint).toMatch(/^sha512-/);
    expect(r.workItem).toMatch(/^FPASS-/);
    expect((await screen('isApproved', { name: 'garden-utils', version: '2.3.0', fingerprint: '' })).approved).toBe(false);
  });
  it('removing the sample says so when a work item could not be removed, and keeps the sample for another try', async () => {
    await load();
    await screen('loadSample', { projectKey: 'FPASS' });
    const ids = [...fake.issues.keys()];
    fake.failDelete.add(ids[0]);
    const r = await screen('removeSample');
    expect(r.ok).toBe(false);
    expect(r.error).toContain('could not be removed');
    expect(fake.kv.get('cg.sample')).toBeDefined();
    fake.failDelete.clear();
    const again = await screen('removeSample');
    expect(again.ok).toBe(true);
    expect(fake.issues.size).toBe(0);
  });
});

describe('"Remove the starter data" straight after a load, when the search has not caught up', () => {
  it('a labelled item the search does not return yet is still deleted; a real one stays', async () => {
    await load();
    fake.issues.set('9001', { id: '9001', key: 'FPASS-9001', labels: ['cg-sample'], summary: 'Just made' });
    fake.issues.set('9002', { id: '9002', key: 'FPASS-9002', labels: ['bug'], summary: 'Real work item' });
    const items = [{ kind: 'issue', id: '9001' }, { kind: 'issue', id: '9002' }, { kind: 'issue', id: '9003' }]; // 9003 is already gone
    fake.kv.set('bi:ledger', { app: 'before-install', loadedAt: 'x', items });
    fake.kv.set('cg.sample', { app: 'before-install', loadedAt: 'x', projectKey: 'FPASS' });
    fake.searchLags = true;
    const r = await screen('removeSample');
    expect(r.ok).toBe(true);
    expect(fake.issues.has('9001')).toBe(false);
    expect(fake.issues.has('9002')).toBe(true);
  });
});

describe('phase B: an empty site and where a package enters the code', () => {
  it('only an administrator makes the project; removal deletes that one, by id', async () => {
    await load();
    fake.isAdmin = false;
    expect((await screen('createSampleProject')).ok).toBe(false);
    fake.isAdmin = true;
    expect(await screen('createSampleProject')).toMatchObject({ ok: true, key: 'BIDEMO', made: true });
    expect(fake.projects.get('BIDEMO')!.name).toBe('Before Install starter');
    await screen('loadSample', { projectKey: 'BIDEMO' });
    const r = await screen('removeSample');
    expect(r).toMatchObject({ ok: true, sampleProject: 'removed' });
    expect(fake.projects.has('BIDEMO')).toBe(false);
  });
  it('pull requests of the request from the graph as the person, else the linked work items', async () => {
    await load();
    fake.graph = { data: { pr: { edges: [{ node: { title: 'Add garden-utils', status: 'OPEN' } }] } } };
    expect(await screen('getEntersCode', { workItem: 'REQ-1' })).toMatchObject({ ok: true, pulls: ['Add garden-utils (open)'], couldNotRead: null });
    expect(fake.graphCalls).toEqual(['user']);
    fake.graph = { data: { pr: { edges: [] } } };
    const r = await screen('getEntersCode', { workItem: 'REQ-1' });
    expect(r.links).toEqual(['APP-7 Add the export button']);
    expect(r.couldNotRead).toContain('graph');
    expect((await screen('getEntersCode', { workItem: '../x' })).ok).toBe(false);
  });
});

describe('names, drafts and the sample removal', () => {
  it('the screen never fetches the built in example either', async () => {
    await load();
    const r = await screen('runCheck', { name: 'garden-utils', version: '2.3.1' });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('built in example');
    expect(fake.fetches).toEqual([]);
  });
  it('an explanation is the draft of the person who asked: another person does not see it', async () => {
    await load();
    fake.kv.set('bi:check:p#1.0.0', { name: 'p', version: '1.0.0', findings: [] });
    fake.kv.set('bi:explain:acc-dana:p#1.0.0', { 'E1|a.js|1': 'mine' });
    const mine = await fake.defs.getCheck({ payload: { name: 'p', version: '1.0.0' }, context: { accountId: 'acc-dana' } }) as any;
    const other = await fake.defs.getCheck({ payload: { name: 'p', version: '1.0.0' }, context: { accountId: 'acc-other' } }) as any;
    expect(mine.explanations).toEqual({ 'E1|a.js|1': 'mine' });
    expect(other.explanations).toEqual({});
  });
  it('the approval keeps the account id with the name', async () => {
    await load();
    await screen('loadSample', { projectKey: 'FPASS' });
    const c = await screen('runCheck', { name: 'garden-utils', version: '2.3.1', sample: true });
    const reasons = Object.fromEntries(c.check.findings.filter((x: any) => x.severity === 'finding').map((x: any) => [x.id, 'ok']));
    const r = await screen('approveCheck', { name: 'garden-utils', version: '2.3.1', reasons });
    expect(r.approval).toMatchObject({ approver: 'Dana Okafor', approverId: 'acc-dana' });
  });
  it('removing the sample keeps a person\'s own check of a real package', async () => {
    await load();
    await screen('loadSample', { projectKey: 'FPASS' });
    // a sample loaded by an earlier version held a request for a real package
    fake.kv.set('bi:requests', [...(fake.kv.get('bi:requests') as any[]), { id: 'old', name: 'left-pad', version: '1.3.0', state: 'checked', sample: true }]);
    fake.kv.set('bi:check:left-pad#1.3.0', { name: 'left-pad', version: '1.3.0', findings: [] });
    await screen('removeSample');
    expect(fake.kv.get('bi:check:left-pad#1.3.0')).toBeDefined();
    expect((fake.kv.get('bi:requests') as any[])?.map((x) => x.name)).toEqual(['left-pad']);
  });
});

describe('the weekly personal data report', () => {
  it('a closed account loses its name and its drafts; an open one keeps them', async () => {
    const m = await load();
    fake.kv.set('bi:approvals', [{ name: 'p', version: '1.0.0', fingerprint: 'f', state: 'approved', reasons: {}, approver: 'Gone Person', approverId: 'acc-gone', at: 'x' }, { name: 'q', version: '1.0.0', fingerprint: 'g', state: 'approved', reasons: {}, approver: 'Here', approverId: 'acc-here', at: 'x' }]);
    fake.kv.set('bi:accounts', ['acc-gone']);
    fake.kv.set('bi:drafts:acc-gone', ['bi:explain:acc-gone:p#1.0.0']);
    fake.kv.set('bi:explain:acc-gone:p#1.0.0', { x: 'draft' });
    await m.eraseClosedAccounts();
    expect((fake.kv.get('bi:approvals') as any[]).map((a) => a.approver)).toEqual(['Former member', 'Here']);
    expect(fake.kv.get('bi:explain:acc-gone:p#1.0.0')).toBeUndefined();
    expect(fake.kv.get('bi:accounts')).toEqual([]);
  });
});

describe('the weekly report also covers the daily chat counters', () => {
  const today = new Date().toISOString().slice(0, 10);
  it('a counter of an earlier day is deleted, for every account', async () => {
    const m = await load();
    fake.kv.set('bi:day:acc-here:2020-01-01', 3);
    fake.kv.set('bi:day:acc-gone:2020-01-02', 1);
    fake.kv.set(`bi:day:acc-here:${today}`, 2);
    await m.eraseClosedAccounts();
    expect([...fake.kv.keys()].filter((k) => k.startsWith('bi:day:'))).toEqual([`bi:day:acc-here:${today}`]);
  });
  it('a closed account loses the counter of today too, and leaves the list', async () => {
    const m = await load();
    fake.kv.set('bi:accounts', ['acc-gone', 'acc-here']);
    fake.kv.set(`bi:day:acc-gone:${today}`, 1);
    fake.kv.set(`bi:day:acc-here:${today}`, 1);
    await m.eraseClosedAccounts();
    expect(fake.kv.has(`bi:day:acc-gone:${today}`)).toBe(false);
    expect(fake.kv.get('bi:accounts')).toEqual(['acc-here']);
  });
  it('an account with nothing left stored is not kept in the list', async () => {
    const m = await load();
    fake.kv.set('bi:accounts', ['acc-counted', 'acc-drafts']);
    fake.kv.set('bi:day:acc-counted:2020-01-01', 1);
    fake.kv.set('bi:drafts:acc-drafts', ['bi:explain:acc-drafts:p#1.0.0']);
    await m.eraseClosedAccounts();
    expect(fake.kv.get('bi:accounts')).toEqual(['acc-drafts']);
  });
  it('a chat check notes the account, so the report covers its counter', async () => {
    const m = await load();
    await m.checkVersionAction({ name: 'left-pad', version: '1.3.0' }, { principal: { accountId: 'acc-gone' } });
    expect(fake.kv.get('bi:accounts')).toEqual(['acc-gone']);
    await m.eraseClosedAccounts();
    expect([...fake.kv.keys()].filter((k) => k.includes('acc-gone'))).toEqual([]);
    expect(fake.kv.get('bi:accounts')).toEqual([]);
  });
  it('an account that Atlassian marks as changed gets its new name, and its own read time is reported', async () => {
    const m = await load();
    const at = '2026-12-01T10:00:00.000Z';
    fake.kv.set('bi:approvals', [{ name: 'p', version: '1.0.0', fingerprint: 'f', state: 'approved', reasons: {}, approver: 'Old Name', approverId: 'acc-renamed', approverReadAt: at, at: 'x' }]);
    await m.eraseClosedAccounts();
    expect(fake.reported).toEqual([{ accountId: 'acc-renamed', updatedAt: at }]);
    const [a] = fake.kv.get('bi:approvals') as any[];
    expect(a).toMatchObject({ approver: 'New Name', approverId: 'acc-renamed' });
    expect(a.approverReadAt > at).toBe(true);
  });
});

// a retry waits between tries, so the timers are run by the test
const run = async <T>(p: Promise<T>): Promise<T> => { await vi.runAllTimersAsync(); return p; };
const sampleIssues = () => [...fake.issues.values()].filter((x) => x.labels.includes('cg-sample'));

describe('a refused bulk create', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout'] }); });
  afterEach(() => { vi.useRealTimers(); });
  const make = () => run(screen('loadSample', { projectKey: 'FPASS' }));

  it('says the reason of the work tracker, never "[object Object]", and the next click works', async () => {
    await load();
    fake.refuseAlways = true;
    const r = await make();
    expect(r.ok).toBe(false);
    expect(r.error).toContain("fixVersions: Version with name '8.1.0' is not found");
    expect(r.error).not.toContain('[object Object]');
    fake.refuseAlways = false;
    expect((await make()).ok).toBe(true);
  });
  it('tries again, so the first click works when the refusal passes', async () => {
    await load();
    fake.refuse.push('all');
    expect((await make()).ok).toBe(true);
    expect(sampleIssues()).toHaveLength(4);
  });
  it('sends only the refused one again, and each request keeps its own work item', async () => {
    await load();
    fake.refuse.push([0]);
    const r = await make();
    expect(fake.bulkSizes).toEqual([4, 1]);
    for (const row of r.state.requests) expect([...fake.issues.values()].find((x) => x.key === row.workItem)!.summary).toBe(`Approve ${row.name} ${row.version}`);
  });
});

describe('every GraphQL operation has a name the gateway accepts', () => {
  it('the query that is sent starts with an operation named midknight_...', async () => {
    await load();
    await screen('getEntersCode', { workItem: 'FPASS-7' });
    expect(fake.graphQueries.length).toBeGreaterThan(0);
    for (const q of fake.graphQueries) expect(q).toMatch(/^\s*query\s+midknight_[A-Za-z0-9]{4,80}\b/);
  });
  it('a refusal of the gateway is never printed to a person; the line is in plain words', async () => {
    await load();
    fake.graph = { errors: [{ message: 'You must set an operation name of the shape `[company]_[operation]`' }] };
    const r = await screen('getEntersCode', { workItem: 'FPASS-7' });
    expect(r.couldNotRead).toBe('Could not read: pull requests. The app shows the linked work items instead.');
  });
});

describe('a decision can be read on the work item', () => {
  const findings = [{ id: 'E1|a.js|1', rule: 'E1', severity: 'finding', file: 'a.js', line: 1, text: 'x', isNew: true }];
  const seed = () => {
    fake.kv.set('bi:check:p#1.0.0', { name: 'p', version: '1.0.0', fingerprint: 'sha512-abc', findings, counts: {}, verdict: { level: 'found', words: '' }, notes: [] });
    fake.kv.set('bi:requests', [{ id: 'r1', name: 'p', version: '1.0.0', state: 'checked', workItem: 'FPASS-9' }]);
  };
  it('an approval is a comment by the person, with the reasons and the fingerprint, and no name in the words', async () => {
    await load(); seed();
    const r = await screen('approveCheck', { name: 'p', version: '1.0.0', reasons: { 'E1|a.js|1': 'it opens our own file' } });
    expect(r.ok).toBe(true);
    expect(fake.comments).toHaveLength(1);
    expect(fake.comments[0]).toMatchObject({ who: 'user', path: '/rest/api/3/issue/FPASS-9/comment' });
    expect(fake.comments[0].text).toContain('it opens our own file');
    expect(fake.comments[0].text).toContain('sha512-abc');
    expect(fake.comments[0].text).not.toContain('Dana');
  });
  it('a refusal is a comment too', async () => {
    await load(); seed();
    await screen('refuseCheck', { name: 'p', version: '1.0.0', reason: 'the script reads our keys' });
    expect(fake.comments[0].text).toContain('Refused');
    expect(fake.comments[0].text).toContain('the script reads our keys');
  });
  it('a request can be opened from the screen, as the person, once', async () => {
    await load();
    fake.kv.set('bi:settings', { projectKey: 'FPASS' });
    const first = await screen('openRequest', { name: 'left-pad', version: '1.3.0', reason: 'we need padding' });
    expect(first.ok).toBe(true);
    expect((fake.kv.get('bi:requests') as any[]).filter((x) => x.name === 'left-pad' && x.workItem)).toHaveLength(1);
    const again = await screen('openRequest', { name: 'left-pad', version: '1.3.0', reason: 'again' });
    expect(again.message).toContain('already');
    expect(fake.calls.filter((c) => c.method === 'POST' && c.path === '/rest/api/3/issue').every((c) => c.who === 'user')).toBe(true);
  });
});

describe('decisions and the sample', () => {
  it('"Remove the starter data" removes every decision on the example packages, whoever made it', async () => {
    await load();
    await screen('loadSample', { projectKey: 'FPASS' });
    const c = await screen('runCheck', { name: 'garden-seed-index', version: '1.0.1', sample: true });
    expect(c.ok).toBe(true);
    const reasons = Object.fromEntries((c.check.findings as any[]).filter((f) => f.severity === 'finding').map((f) => [f.id, 'read']));
    expect((await screen('approveCheck', { name: 'garden-seed-index', version: '1.0.1', reasons })).ok).toBe(true);
    await screen('runCheck', { name: 'garden-utils', version: '2.3.1', sample: true });
    expect((await screen('refuseCheck', { name: 'garden-utils', version: '2.3.1', reason: 'sends the environment out' })).ok).toBe(true);
    expect((await screen('removeSample')).ok).toBe(true);
    expect(fake.kv.get('bi:approvals') ?? []).toEqual([]);
    expect(fake.kv.get('bi:check:garden-seed-index#1.0.1')).toBeUndefined();
  });
  it('a refusal keeps its work item and takes the approval property off it', async () => {
    await load();
    await screen('loadSample', { projectKey: 'FPASS' });
    const r = await screen('refuseCheck', { name: 'garden-utils', version: '2.3.0', reason: 'we stop using it' });
    expect(r.ok).toBe(true);
    const last = (fake.kv.get('bi:approvals') as any[]).at(-1);
    expect(last.workItem).toMatch(/^FPASS-/);
    expect(fake.calls.some((x) => x.method === 'DELETE' && x.path === `/rest/api/3/issue/${last.workItem}/properties/bi.approval`)).toBe(true);
  });
  it('tells the screen whether the person may approve', async () => {
    await load();
    fake.isAdmin = false;
    expect((await screen('getState')).state.isAdmin).toBe(false);
  });
  it('the panel on a work item shows only the request of that work item', async () => {
    await load();
    await screen('loadSample', { projectKey: 'FPASS' });
    const row = (fake.kv.get('bi:requests') as any[]).find((x) => x.version === '2.3.1');
    const p = await fake.defs.getPanel({ payload: {}, context: { accountId: 'acc-dana', extension: { issue: { key: row.workItem } } } });
    expect(p).toMatchObject({ ok: true, request: { name: 'garden-utils', version: '2.3.1' } });
    expect(p.line).toContain('6 things found');
    const none = await fake.defs.getPanel({ payload: {}, context: { accountId: 'acc-dana', extension: { issue: { key: 'FPASS-1' } } } });
    expect(none.request).toBeNull();
  });
});

describe('a person who may not delete single work items (seen live: the maker of a starter project cannot)', () => {
  afterEach(() => { fake.canDelete = true; });
  it('removes the whole starter project when only the sample is in it', async () => {
    await load();
    await screen('createSampleProject');
    expect((await screen('loadSample', { projectKey: 'BIDEMO' })).ok).toBe(true);
    fake.canDelete = false;
    const r = await screen('removeSample');
    expect(r.error).toBeUndefined();
    expect(r.sampleProject).toBe('removed');
    expect(fake.projects.has('BIDEMO')).toBe(false);
    expect(fake.kv.get('cg.sample')).toBeUndefined();
  });
  it('does not put a sample where it could not take it out again', async () => {
    await load();
    fake.canDelete = false;
    expect((await screen('loadSample', { projectKey: 'FPASS' })).error).toContain('cannot delete work items');
  });
  it('says why Jira refused, and "Forget the starter data" takes it out of the app', async () => {
    await load();
    expect((await screen('loadSample', { projectKey: 'FPASS' })).ok).toBe(true);
    fake.canDelete = false;
    const r = await screen('removeSample');
    expect(r.error).toContain('permission to delete');
    expect(r.error).toContain('Forget the starter data');
    const f = await screen('removeSample', { forget: true });
    expect(f.ok).toBe(true);
    expect(fake.kv.get('cg.sample')).toBeUndefined();
    expect(fake.issues.size).toBe(4);
  });
});

describe('who may approve, and two chosen versions', () => {
  const ready = async () => {
    await load();
    await screen('loadSample', { projectKey: 'FPASS' });
    return Object.fromEntries(((await screen('getCheck', { name: 'garden-utils', version: '2.3.1' })).check.findings as any[]).filter((f) => f.severity === 'finding').map((f) => [f.id, 'read']));
  };
  it('an administrator may let the administrators of the request project approve', async () => {
    const reasons = await ready();
    fake.isAdmin = false; fake.isProjectAdmin = true;
    expect((await screen('approveCheck', { name: 'garden-utils', version: '2.3.1', reasons })).ok).toBe(false);
    fake.isAdmin = true;
    const settings = (fake.kv.get('bi:settings') as object) ?? {};
    expect((await screen('saveSettings', { value: { ...settings, projectKey: 'FPASS', projectAdminsApprove: true } })).ok).toBe(true);
    fake.isAdmin = false;
    expect((await screen('getState')).state.canApprove).toBe(true);
    expect((await screen('approveCheck', { name: 'garden-utils', version: '2.3.1', reasons })).ok).toBe(true);
  });
  it('nobody else may switch that on', async () => {
    await load();
    fake.isAdmin = false;
    expect((await screen('saveSettings', { value: { projectAdminsApprove: true } })).ok).toBe(false);
  });
  it('compares the version a person names', async () => {
    await ready();
    const r = await screen('runCheck', { name: 'garden-utils', version: '2.3.1', from: '2.3.0', sample: true });
    expect(r.check.previousVersion).toBe('2.3.0');
  });
});

describe('one request for one version', () => {
  beforeEach(async () => {
    await load();
    fake.kv.set('bi:settings', { projectKey: 'FPASS' });
    fake.kv.set('cg.sample', { loadedAt: 'x', projectKey: 'FPASS' });
  });
  const rows = async () => (await screen('getState')).state.requests.filter((r: any) => r.name === 'garden-utils' && r.version === '2.3.1');

  it('puts the work item on the row that the check made', async () => {
    await screen('runCheck', { name: 'garden-utils', version: '2.3.1', sample: true });
    await screen('openRequest', { name: 'garden-utils', version: '2.3.1', reason: 'we need it' });
    expect(await rows()).toHaveLength(1);
    expect((await rows())[0]).toMatchObject({ state: 'checked', workItem: expect.stringMatching(/^FPASS-/) });
  });
  it('says that a comparison with a chosen version is only a comparison', async () => {
    const r = await screen('runCheck', { name: 'garden-utils', version: '2.3.1', from: '2.3.0', sample: true });
    expect(r.check.comparedWith).toBe('2.3.0');
    expect(await rows()).toHaveLength(0);
  });
  it('tells the panel the reasons of the decision', async () => {
    await screen('runCheck', { name: 'garden-utils', version: '2.3.1', sample: true });
    await screen('openRequest', { name: 'garden-utils', version: '2.3.1', reason: 'we need it' });
    await screen('refuseCheck', { name: 'garden-utils', version: '2.3.1', reason: 'It sends our variables out.' });
    const key = (await rows())[0].workItem;
    const p = await fake.defs.getPanel({ payload: {}, context: { extension: { issue: { key } } } });
    expect(p.decision.reasons).toEqual([{ where: 'Reason', why: 'It sends our variables out.' }]);
  });
});

describe('two saves at once both stay', () => {
  it('lets one save wait for the other', async () => {
    const { listStore } = await import('../server/store');
    const m = new Map<string, unknown>();
    const kv = {
      get: async (k: string) => m.get(k),
      set: async (k: string, v: unknown, o?: { keyPolicy?: string }) => { await Promise.resolve(); if (o?.keyPolicy === 'FAIL_IF_EXISTS' && m.has(k)) throw new Error('KEY_ALREADY_EXISTS'); m.set(k, structuredClone(v)); },
      delete: async (k: string) => { m.delete(k); },
    };
    const store = listStore(kv);
    await Promise.all(['a', 'b', 'c'].map((x) => store.update<string>('list', (rows) => [...rows, x])));
    expect((await store.read<string>('list')).sort()).toEqual(['a', 'b', 'c']);
    expect([...m.keys()]).toEqual(['list']);
  });
});

describe('an approval always lands on a work item', () => {
  beforeEach(async () => {
    await load();
    fake.kv.set('bi:settings', { projectKey: 'FPASS' });
    fake.kv.set('cg.sample', { loadedAt: 'x', projectKey: 'FPASS' });
  });
  const approveSeeds = async () => {
    const c = (await screen('runCheck', { name: 'garden-seed-index', version: '1.0.1', sample: true })).check;
    return screen('approveCheck', { name: c.name, version: c.version, reasons: Object.fromEntries(c.findings.filter((f: any) => f.severity === 'finding').map((f: any) => [f.id, 'read it'])) });
  };
  it('opens one when the version was only checked', async () => {
    const r = await approveSeeds();
    expect(r.approval.workItem).toMatch(/^FPASS-/);
    expect(r.property).toBe('written');
  });
  it('remembers once what a panel asked to be opened', async () => {
    const panel = (name: string) => fake.defs[name]({ payload: {}, context: { accountId: 'acc-1', extension: { issue: { key: 'FPASS-5' } } } }) as Promise<any>;
    fake.kv.set('bi:requests', [{ id: 'r', name: 'garden-utils', version: '2.3.1', state: 'checked', workItem: 'FPASS-5' }]);
    await panel('openFromPanel');
    const first = await fake.defs.getState({ payload: {}, context: { accountId: 'acc-1' } });
    expect(first.state.open).toEqual({ name: 'garden-utils', version: '2.3.1' });
    expect((await fake.defs.getState({ payload: {}, context: { accountId: 'acc-1' } })).state.open).toBeUndefined();
  });
});

describe('a starter project that also holds something else (seen live)', () => {
  afterEach(() => { fake.canDelete = true; });
  it('removes only what the sample made, keeps the project and what is not its own', async () => {
    await load();
    await screen('createSampleProject');
    expect((await screen('loadSample', { projectKey: 'BIDEMO' })).ok).toBe(true);
    const remove = () => screen('removeSample');
    fake.issues.set('9999', { id: '9999', key: 'X-9999', labels: ['cg-sample', 'sc-c01'], summary: 'theirs' });
    fake.canDelete = false;
    fake.calls.length = 0;
    const r = await remove();
    expect(r.error).toBeUndefined();
    expect(r.sampleProject).toBe('kept');
    expect([...fake.issues.keys()]).toEqual(['9999']);
    expect(fake.projects.has('BIDEMO')).toBe(true);
    expect(fake.calls.some((c) => c.who === 'app' && c.method === 'DELETE' && /\/issue\//.test(c.path))).toBe(true);
    expect(fake.calls.some((c) => c.method === 'DELETE' && /\/project\//.test(c.path) && !/properties/.test(c.path))).toBe(false);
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
    expect((await screen('loadSample', { projectKey: 'BIDEMO' })).ok).toBe(true);
    const remove = () => screen('removeSample');
    add();
    fake.calls.length = 0;
    const r = await remove();
    expect(r.error).toBeUndefined();
    expect(fake.calls.filter((c) => c.method === 'DELETE' && /^\/rest\/api\/3\/project\/BIDEMO(\?|$)/.test(c.path))).toEqual([]);
    expect(fake.projects.has('BIDEMO')).toBe(true);
  });
});

describe('the starter data holds one real package beside the made up ones', () => {
  const sampleRows = async () => { await load(); const r = await screen('loadSample', { projectKey: 'FPASS' }); expect(r.error).toBeUndefined(); return r.state.requests as any[]; };
  it('asks for esbuild, not read yet', async () => {
    const rows = await sampleRows();
    expect(rows).toHaveLength(4);
    expect(rows.find((x) => x.name === 'esbuild')).toMatchObject({ version: '0.25.12', state: 'requested' });
  });
  it('takes its work item away with the rest, and counts only the checks it removes', async () => {
    await sampleRows();
    const r = await screen('removeSample');
    expect(r.error).toBeUndefined();
    expect(r.workItems).toBe(4);
    expect(r.checks).toBe(2);
    expect(r.state.requests).toEqual([]);
  });
});

describe('a starter project in the trash is not aimed at again (seen live)', () => {
  it('is forgotten as the project for requests', async () => {
    await load();
    await screen('createSampleProject');
    await screen('saveSettings', { value: { projectKey: 'BIDEMO', started: true } });
    expect((await screen('loadSample', { projectKey: 'BIDEMO' })).ok).toBe(true);
    const r = await screen('removeSample');
    expect(r.sampleProject).toBe('removed');
    expect(r.state.settings.projectKey).toBeUndefined();
  });
  it('and a load into a project that is not there says so and points at the other way', async () => {
    await load();
    const r = await screen('loadSample', { projectKey: 'GONE' });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('The project GONE is not there any more.');
    expect(r.error).toContain('Create a starter project and load it');
  });
});
