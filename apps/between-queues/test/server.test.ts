// The server with Forge replaced by small fakes. The fake Jira runs JQL with the engine's own reader, so a filter,
// a scope and a page of results behave like Jira's.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseJql, evaluate } from '@cg/engine-between-queues';
import { PUBLIC_SPRINTS, HADOOP_WEEK, EXAMPLE, SAMPLE_PAIR } from '@cg/engine-between-queues/fixtures';

const fake = vi.hoisted(() => ({
  kv: new Map<string, unknown>(),
  defs: {} as Record<string, (req: unknown) => Promise<any>>,
  issues: [] as { id: string; key: string; fields: Record<string, unknown> }[],
  filters: new Map<string, { id: string; name: string; jql: string; description?: string; owner?: string }>(),
  projects: new Map<string, { id: string; key: string; description?: string }>(),
  hidden: new Set<string>(),
  calls: [] as { who: 'user' | 'app'; method: string; path: string }[],
  pageSize: 5,
  emptyFirstPage: false,
  searchStatus: 0,
  isAdmin: true,
  me: 'acct-1',
  nextId: 100,
  componentsOnCreate: true,
  components: new Map<string, string>(),
  boardFilters: false,
  // Jira's default: a new saved filter is private, so the app, reading with nobody signed in, gets 404 for it
  privateFilters: false,
  // saved filters the person can no longer read, and a service desk they are no longer an agent of
  unshared: new Set<string>(),
  notAgent: false,
  permStatus: 0,
  deleteIssueStatus: 0,
  desks: [] as { id: string; projectKey: string; projectName: string; queues: { id: string; name: string; jql: string }[] }[],
  // people Jira will name when the app asks (GET /rest/api/3/user?accountId=); any other account id gets 404
  users: { 'acct-7': 'Dana Editor' } as Record<string, string>,
}));

vi.mock('@forge/kvs', () => ({
  kvs: {
    get: async (k: string) => structuredClone(fake.kv.get(k)),
    set: async (k: string, v: unknown) => { fake.kv.set(k, structuredClone(v)); },
    delete: async (k: string) => { fake.kv.delete(k); },
  },
}));
vi.mock('@forge/resolver', () => ({
  default: class { define(n: string, f: (r: unknown) => Promise<any>) { fake.defs[n] = f; } getDefinitions() { return fake.defs; } },
}));
vi.mock('@forge/api', () => {
  const route = (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, x, i) => a + x + (i < v.length ? encodeURIComponent(String(v[i])) : ''), '');
  const requester = (who: 'user' | 'app') => ({
    requestJira: async (path: string, init: { method?: string; body?: string }) => {
      const method = init?.method ?? 'GET';
      const p = String(path);
      fake.calls.push({ who, method, path: p });
      const body = init?.body ? JSON.parse(init.body) : undefined;
      const res = (o: unknown, status = 200) => ({ ok: status < 400, status, statusText: '', text: async () => (o === undefined ? '' : JSON.stringify(o)) });
      if (p === '/rest/api/3/search/jql') {
        if (fake.searchStatus) return res({ errorMessages: ['Refused by the fake.'] }, fake.searchStatus);
        const keyList = /^key in \(([^)]*)\)$/.exec(String(body.jql));
        if (keyList) {
          const want = keyList[1].split(',').map((k) => k.trim());
          return res({ issues: fake.issues.filter((i) => want.includes(i.key) && (who === 'app' || !fake.hidden.has(i.key))).map((i) => ({ key: i.key, id: i.id })) });
        }
        const q = parseJql(String(body.jql));
        if (!q.ok) return res({ errorMessages: [`Error in the JQL Query: ${q.reason}`] }, 400);
        const seen = fake.issues.filter((i) => who === 'app' || !fake.hidden.has(i.key));
        const hits: string[] = [];
        for (const i of seen) {
          const r = evaluate(q.node, i, { viewer: fake.me });
          if (!r.ok) return res({ errorMessages: [r.reason] }, 400);
          if (r.match) hits.push(i.key);
        }
        if (fake.emptyFirstPage && !body.nextPageToken) return res({ issues: [], nextPageToken: '0' });
        const from = Number(body.nextPageToken ?? 0);
        const size = Math.min(fake.pageSize, body.maxResults);
        const page = hits.slice(from, from + size);
        return res({ issues: page.map((key) => ({ key, id: fake.issues.find((i) => i.key === key)?.id })), ...(from + size < hits.length ? { nextPageToken: String(from + size) } : {}) });
      }
      let m: RegExpExecArray | null;
      if ((m = /^\/rest\/api\/3\/filter\/(\d+)$/.exec(p))) {
        const f = fake.filters.get(m[1]);
        if (who === 'user' && method === 'GET' && fake.unshared.has(m[1])) return res({ errorMessages: ['The selected filter is not available to you.'] }, 404);
        if (fake.privateFilters && who === 'app') return res({ errorMessages: ['The selected filter is not available to you, perhaps it has been deleted or had its permissions changed.'] }, 404);
        if (!f) return res({ errorMessages: ['The selected filter is not available to you, perhaps it has been deleted or had its permissions changed.'] }, 404);
        if (method === 'PUT') {
          // Jira: only the owner may change a filter
          if (f.owner && f.owner !== fake.me) return res({ errorMessages: ['Only the owner of this filter can change it.'] }, 400);
          f.jql = body.jql; return res(f);
        }
        if (method === 'DELETE') { fake.filters.delete(m[1]); return res(undefined, 204); }
        return res(f);
      }
      if (p.startsWith('/rest/api/3/filter/search')) return res({ values: [...fake.filters.values()] });
      if (fake.desks.length && p.startsWith('/rest/servicedeskapi/servicedesk')) {
        if (/^\/rest\/servicedeskapi\/servicedesk(\?|$)/.test(p)) return res({ values: fake.desks.map((d) => ({ id: d.id, projectKey: d.projectKey, projectName: d.projectName })) });
        const dq = /^\/rest\/servicedeskapi\/servicedesk\/(\d+)\/queue(?:\/(\d+))?/.exec(p);
        if (dq && fake.notAgent && who === 'user') return res({ errorMessages: ['You are not an agent of this service desk.'] }, 403);
        const desk = dq && fake.desks.find((d) => d.id === dq[1]);
        if (!desk) return res({ errorMessages: ['No service desk.'] }, 404);
        if (dq![2]) { const one = desk.queues.find((q) => q.id === dq![2]); return one ? res(one) : res({}, 404); }
        return res({ values: desk.queues });
      }
      if (p.startsWith('/rest/servicedeskapi/servicedesk')) return res({ errorMessages: ['No service desk.'] }, 404);
      if (p.startsWith('/rest/api/3/project/search')) return res({ values: [...fake.projects.values()].map((x) => ({ key: x.key, name: x.key })) });
      if (p === '/rest/api/3/filter' && method === 'POST') {
        const id = String(fake.nextId++);
        fake.filters.set(id, { id, ...body });
        return res({ id, ...body });
      }
      if (p === '/rest/api/3/permissions/check' && method === 'POST') {
        // Jira: which of these tickets may that account browse; the hidden set is what acct-1 may not see
        if (fake.permStatus) return res({ errorMessages: ['Refused by the fake.'] }, fake.permStatus);
        const ids: string[] = (body.projectPermissions?.[0]?.issues ?? []).map(String);
        const ok = fake.issues.filter((i) => ids.includes(i.id) && !(body.accountId === 'acct-1' && fake.hidden.has(i.key))).map((i) => Number(i.id));
        return res({ projectPermissions: [{ permission: 'BROWSE_PROJECTS', issues: ok }], globalPermissions: [] });
      }
      if (p.startsWith('/rest/api/3/mypermissions')) return res({ permissions: { ADMINISTER: { havePermission: fake.isAdmin } } });
      if (p === '/rest/api/3/myself') return res({ accountId: fake.me });
      if (p.startsWith('/rest/api/3/user?accountId=')) {
        const id = decodeURIComponent(p.slice('/rest/api/3/user?accountId='.length));
        return fake.users[id] ? res({ accountId: id, displayName: fake.users[id] }) : res({ errorMessages: ['Specified user does not exist or you do not have required permissions'] }, 404);
      }
      if ((m = /^\/rest\/api\/3\/project\/([A-Z0-9]+)(\?.*)?$/.exec(p))) {
        const pr = fake.projects.get(m[1]);
        if (method === 'DELETE') { if (!pr) return res({}, 404); fake.projects.delete(m[1]); fake.issues = fake.issues.filter((i) => i.fields.project !== m![1]); return res(undefined, 204); }
        return pr ? res(pr) : res({ errorMessages: ['No project could be found'] }, 404);
      }
      if (p === '/rest/api/3/project' && method === 'POST') {
        const id = String(fake.nextId++);
        fake.projects.set(body.key, { id, key: body.key, description: body.description });
        // Jira makes a board with the scrum template, and the board's own filter, owned by the person
        if (fake.boardFilters) { const fid = String(fake.nextId++); fake.filters.set(fid, { id: fid, name: `Filter for ${body.key} board`, jql: `project = "${body.key}" ORDER BY Rank ASC` }); }
        return res({ id, key: body.key }, 201);
      }
      if (/\/issue\/createmeta\/[A-Z0-9]+\/issuetypes$/.test(p)) return res({ issueTypes: [{ id: '10001', name: 'Story', subtask: false }] });
      if (/\/issue\/createmeta\/[A-Z0-9]+\/issuetypes\/10001/.test(p)) return res({ fields: [{ fieldId: 'summary', name: 'Summary' }, ...(fake.componentsOnCreate ? [{ fieldId: 'components', name: 'Components' }] : [])] });
      if (p === '/rest/api/3/component' && method === 'POST') {
        if (!fake.projects.has(body.project)) return res({ errorMessages: ['No project could be found'] }, 404);
        const id = String(fake.nextId++);
        fake.components.set(id, body.name);
        return res({ id, name: body.name, project: body.project }, 201);
      }
      if ((m = /^\/rest\/api\/3\/issue\/(\d+)\?overrideScreenSecurity=true/.exec(p)) && method === 'PUT') {
        const i = fake.issues.find((x) => x.id === m![1]);
        if (!i) return res({}, 404);
        i.fields.component = body.fields.components.map((c: { id: string }) => fake.components.get(c.id));
        return res(undefined, 204);
      }
      if ((m = /^\/rest\/api\/3\/issue\/(\d+)(\?.*)?$/.exec(p)) && (method === 'GET' || method === 'DELETE')) {
        const i = fake.issues.find((x) => x.id === m![1]);
        if (!i) return res({ errorMessages: ['Issue does not exist or you do not have permission to see it.'] }, 404);
        if (method === 'DELETE') { if (fake.deleteIssueStatus) return res({ errorMessages: ['You do not have permission to delete issues in this project.'] }, fake.deleteIssueStatus); fake.issues = fake.issues.filter((x) => x !== i); return res(undefined, 204); }
        return res({ id: i.id, key: i.key, fields: { summary: i.fields.summary, project: { key: i.fields.project } } });
      }
      if (p === '/rest/api/3/issue/bulk') {
        const made = body.issueUpdates.map((u: any) => {
          const id = String(fake.nextId++);
          const project = u.fields.project.key;
          const key = `${project}-${fake.issues.filter((i) => i.fields.project === project).length + 1}`;
          if (u.fields.components && !fake.componentsOnCreate) throw new Error('components are not on the create form');
          fake.issues.push({ id, key, fields: { project, summary: u.fields.summary, component: (u.fields.components ?? []).map((c: { id: string }) => fake.components.get(c.id)), labels: u.fields.labels ?? [] } });
          return { id, key };
        });
        return res({ issues: made, errors: [] }, 201);
      }
      return res({ errorMessages: [`no fake for ${method} ${p}`] }, 500);
    },
  });
  return { default: { asUser: () => requester('user'), asApp: () => requester('app') }, route };
});

const mod = await import('../server/index');
const call = (name: string, payload: unknown = {}, accountId = fake.me) => fake.defs[name]({ payload, context: { accountId } });

/** A project shaped like public sprint 4: same owner and estimate pattern. */
function sprintProject(key = 'LIVE') {
  fake.projects.set(key, { id: '9', key });
  const s4 = PUBLIC_SPRINTS.find((s) => s.sprintId === 4)!;
  s4.tickets.forEach((t, n) => fake.issues.push({ id: String(500 + n), key: `${key}-${n + 1}`, fields: { project: key, assignee: t.assigned ? 'acct-2' : null, 'story points': t.points } }));
  fake.filters.set('1', { id: '1', name: 'Assigned', jql: `project = ${key} AND assignee is not EMPTY` });
  fake.filters.set('2', { id: '2', name: 'Estimated', jql: `project = ${key} AND "Story point estimate" is not EMPTY ORDER BY rank` });
}
const liveInput = (key = 'LIVE') => ({ scope: { source: 'live', jql: `project = ${key}` }, first: { kind: 'filter', id: '1' }, second: { kind: 'filter', id: '2' } });

beforeEach(() => {
  fake.kv.clear(); fake.issues = []; fake.filters.clear(); fake.projects.clear(); fake.hidden.clear(); fake.calls = [];
  fake.unshared.clear(); fake.notAgent = false;
  fake.pageSize = 5; fake.emptyFirstPage = false; fake.searchStatus = 0; fake.isAdmin = true; fake.me = 'acct-1'; fake.nextId = 100; fake.componentsOnCreate = true; fake.components.clear(); fake.boardFilters = false; fake.privateFilters = false; fake.permStatus = 0; fake.desks = []; fake.deleteIssueStatus = 0;
});

// The app has no project or component write scopes. Every test fails if any code path it runs makes, deletes or
// changes a project, or makes a component.
afterEach(() => {
  const name = expect.getState().currentTestName ?? '';
  const hits = fake.calls.filter((c) => (c.method !== 'GET' && /^\/rest\/api\/3\/project(?:\/|$)/.test(c.path)) || /^\/rest\/api\/3\/component\b/.test(c.path));
  expect(hits, `${name}: a sample-only scope was used`).toEqual([]);
});

describe("the first screen on an empty site: XWiki's own release filter, on that release's real tickets", () => {
  it('opens on the release notes filter and its opposite: 90 tickets, 3 missing, queues of 22 and 65, with no Jira call', async () => {
    const r = await call('check', {});
    expect(r.ok).toBe(true);
    expect(r.answer.rules).toMatchObject({ first: 'component = "Development Issues only"', second: 'component != "Development Issues only"' });
    expect(r.answer.headline).toBe('90 tickets. 3 missing. 0 in both queues.');
    expect([r.answer.first, r.answer.second]).toEqual([22, 65]);
    expect(r.answer.missing).toEqual(['XWIKI-22484', 'XWIKI-22627', 'XWIKI-22649']);
    expect(r.answer.scopeLabel).toBe('XWiki 16.10.0: its 90 fixed tickets, as public on 11 Feb 2025');
    expect(r.answer.values['XWIKI-22627']).toEqual({ Component: 'none', 'Work type': 'Bug' });
    expect(fake.calls.filter((c) => c.path.includes('search'))).toHaveLength(0);
  });
  it('the Hadoop week still runs when named, with its own pair', async () => {
    const r = await call('check', { scope: { source: 'public', set: 'hadoop' }, first: { kind: 'typed', jql: 'component = common' }, second: { kind: 'typed', jql: 'component != common' } });
    expect(r.answer.headline).toBe('10 tickets. 4 missing. 0 in both queues.');
    expect(r.answer.scopeLabel).toBe('Apache Hadoop: the 10 open tickets made 2019-05-06 to 2019-05-12');
    expect(r.answer.values['HADOOP-16303']).toEqual({ Component: 'common, test', 'Work type': 'Bug' });
  });
  it('the owner pair still runs on public sprint 4', async () => {
    const r = await call('check', { scope: { source: 'public', sprintId: 4 }, first: { kind: 'typed', jql: 'assignee = currentUser()' }, second: { kind: 'typed', jql: 'assignee != currentUser()' } });
    expect(r.answer.headline).toBe('12 tickets. 7 missing. 0 in both queues.');
    expect(r.answer.values['JSWSERVER-4660']).toEqual({ Owner: 'nobody', 'Story points': 'none' });
  });
});

describe('a live site: the same check on real filters, read page by page', () => {
  it('reads both saved filters, pages of 5, and finds the same 4 and 4', async () => {
    sprintProject();
    const r = await call('check', liveInput());
    expect(r.answer.headline).toBe('12 tickets. 4 missing. 4 in both queues.');
    expect([r.answer.first, r.answer.second]).toEqual([5, 7]);
    expect(r.answer.rules.second).toBe('project = LIVE AND "Story point estimate" is not EMPTY'); // ORDER BY dropped
    expect(fake.calls.filter((c) => c.path === '/rest/api/3/search/jql').length).toBeGreaterThanOrEqual(3 + 2 + 1);
  });
  it('an empty first page with a token is not the end', async () => {
    sprintProject();
    fake.emptyFirstPage = true;
    expect((await call('check', liveInput())).answer.total).toBe(12);
  });
  it('every read for the screen runs as the person', async () => {
    sprintProject();
    await call('check', liveInput());
    await call('sources');
    expect(fake.calls.every((c) => c.who === 'user')).toBe(true);
  });
  it('a viewer who cannot see some tickets gets a count of only what they see', async () => {
    sprintProject();
    fake.hidden = new Set(['LIVE-1', 'LIVE-2']);
    const r = await call('check', liveInput());
    expect(r.answer.total).toBe(10);
    expect([...r.answer.missing, ...r.answer.twice, ...r.answer.onlyFirst, ...r.answer.onlySecond]).not.toContain('LIVE-1');
  });
});

describe('a partial or failed read never looks clean', () => {
  it('a deleted filter', async () => {
    sprintProject();
    fake.filters.delete('2');
    const r = await call('check', liveInput());
    expect(r.answer.state).toBe('partial');
    expect(r.answer.line).toMatch(/filter of this check is gone/);
    expect(r.answer.missing).toEqual([]);
  });
  it('a rule Jira refuses', async () => {
    sprintProject();
    const r = await call('check', { ...liveInput(), second: { kind: 'typed', jql: 'assignee in membersOf("x")' } });
    expect(r.answer.state).toBe('partial');
    expect(r.answer.line).toMatch(/could not read this rule/);
  });
  it('a refused read', async () => {
    sprintProject();
    fake.searchStatus = 403;
    const r = await call('check', liveInput());
    expect(r.answer.state).toBe('partial');
    expect(r.answer.line).toMatch(/refused/);
  });
  it('a partial count cannot be saved as a check', async () => {
    sprintProject();
    fake.filters.delete('2');
    const r = await call('saveCheck', { ...liveInput(), name: 'x', keep: 'first' });
    expect(r.ok).toBe(false);
  });
});

describe('the repair and the saved check, on live filters', () => {
  it('the repair preview also says when the usual quick fix would count tickets twice', async () => {
    sprintProject();
    const r = await call('repair', { scope: { source: 'live', jql: 'project = LIVE' }, first: { kind: 'typed', jql: 'assignee = currentUser() OR priority = Highest' }, second: { kind: 'typed', jql: 'assignee != currentUser() AND priority != Highest' }, keep: 'first' });
    expect(r.quick.rule).toBe('assignee != currentUser() AND priority != Highest OR assignee is EMPTY OR priority is EMPTY');
    expect(r.quick.both.length).toBeGreaterThan(0);
  });
  it('for my work and everyone else, the quick fix is right and the preview says nothing more', async () => {
    sprintProject();
    const r = await call('repair', { scope: { source: 'live', jql: 'project = LIVE' }, first: { kind: 'typed', jql: 'assignee = currentUser()' }, second: { kind: 'typed', jql: 'assignee != currentUser()' }, keep: 'first' });
    expect(r.quick.rule).toBe('assignee != currentUser() OR assignee is EMPTY');
    expect(r.quick.both).toEqual([]);
  });
  it('preview repair: 5 and 7 stay, nothing missing, nothing twice; nothing in Jira changes', async () => {
    sprintProject();
    const before = JSON.stringify([...fake.filters.values()]);
    const r = await call('repair', { ...liveInput(), keep: 'first' });
    expect(r.after.headline).toBe('12 tickets. 0 missing. 0 in both queues.');
    expect([r.after.first, r.after.second]).toEqual([5, 7]);
    expect(r.fix.second).toContain('assignee is EMPTY');
    expect(JSON.stringify([...fake.filters.values()])).toBe(before);
    expect(fake.calls.some((c) => c.method !== 'GET' && c.method !== 'POST')).toBe(false);
  });
  it('save, fix the filter in Jira, run again: passes; put the old filter back: fails on the same tickets', async () => {
    sprintProject();
    const saved = await call('saveCheck', { ...liveInput(), name: 'Triage split', keep: 'first' });
    expect(saved.check.cases).toHaveLength(8);
    const id = saved.check.id;
    const old = fake.filters.get('2')!.jql;
    fake.filters.get('2')!.jql = 'project = LIVE AND assignee is EMPTY';
    const good = await call('runCheck', { id });
    expect(good.run.pass).toBe(true);
    fake.filters.get('2')!.jql = old;
    const bad = await call('runCheck', { id });
    expect(bad.run.pass).toBe(false);
    expect(bad.run.failing).toHaveLength(8);
    expect(bad.run.line).toMatch(/^Failed\. LIVE-\d+ is in (neither|both)/);
  });
  it('on the public release: save, use the repair, pass; put the old rule back, fail on the 3 tickets with no component', async () => {
    const saved = await call('saveCheck', { name: 'XWiki 16.10.0', keep: 'first' });
    const id = saved.check.id;
    expect(saved.check.cases).toHaveLength(3);
    // it runs once on save, so the card says Failed at once, never "not run yet"
    expect(saved.check.lastRun.pass).toBe(false);
    expect(saved.check.lastRun.failing).toHaveLength(3);
    const fix = await call('repair', { keep: 'first' });
    expect(fix.fix.second).toBe('component != "Development Issues only" OR component is EMPTY');
    await call('setCheckRules', { id, second: { kind: 'typed', jql: fix.fix.second } });
    expect((await call('runCheck', { id })).run.pass).toBe(true);
    await call('setCheckRules', { id, restore: true });
    const again = await call('runCheck', { id });
    expect(again.run.pass).toBe(false);
    expect(again.run.failing).toHaveLength(3);
    expect(again.run.line).toContain('XWIKI-22484 is in neither queue');
  });
  it('a clean count has nothing to remember, so it is not saved', async () => {
    const r = await call('saveCheck', { second: { kind: 'typed', jql: 'component != "Development Issues only" OR component is EMPTY' }, name: 'x', keep: 'first' });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/Nothing went wrong/);
  });
  it('a saved filter cannot be swapped for typed text through setCheckRules, and filters stay filters', async () => {
    sprintProject();
    const saved = await call('saveCheck', { ...liveInput(), name: 'x', keep: 'first' });
    const r = await call('setCheckRules', { id: saved.check.id, second: { kind: 'filter', id: '1' } });
    expect(r.ok).toBe(false);
  });
});

describe('privacy: saved checks belong to one person', () => {
  it('another person sees none of them and cannot run or delete one by id', async () => {
    const saved = await call('saveCheck', { name: 'Mine', keep: 'first' });
    expect((await call('getState', {}, 'acct-9')).checks).toEqual([]);
    expect((await call('runCheck', { id: saved.check.id }, 'acct-9')).ok).toBe(false);
    expect((await call('deleteCheck', { id: saved.check.id }, 'acct-9')).ok).toBe(false);
    expect((await call('getState')).checks).toHaveLength(1);
  });
  it('the actions read the caller from the context, never from the input', async () => {
    await call('saveCheck', { name: 'Mine', keep: 'first' });
    const theirs = await mod.savedChecksAction({ accountId: fake.me }, { principal: { accountId: 'acct-9' } });
    expect(JSON.parse(theirs).checks).toEqual([]);
    const mine = await mod.savedChecksAction({}, { principal: { accountId: fake.me } });
    expect(JSON.parse(mine).checks).toHaveLength(1);
  });
});

describe('round 39: past the monthly fair use the server counts nothing, public or live', () => {
  const month = async () => (await import('@cg/kit')).monthKey(new Date());
  const useUp = async () => { fake.kv.set(`meter:${await month()}:gbSeconds`, 501); };
  it('the public snapshot is refused, with no Jira call', async () => {
    await useUp();
    fake.calls = [];
    const r = await call('check', {});
    expect(r.ok).toBe(false);
    expect(r.error).toBe('Monthly fair use reached. Counting resumes next month.');
    expect(fake.calls).toHaveLength(0);
  });
  it('a live scope is refused, with no Jira call', async () => {
    await useUp();
    sprintProject();
    fake.calls = [];
    const r = await call('check', liveInput());
    expect(r.ok).toBe(false);
    expect(r.error).toBe('Monthly fair use reached. Counting resumes next month.');
    expect(fake.calls).toHaveLength(0);
  });
  it('a refused call is counted as a run, and its compute is only the time to refuse', async () => {
    await useUp();
    const m = await month();
    const runs = Number(fake.kv.get(`meter:${m}:runs`) ?? 0);
    await call('check', {});
    expect(Number(fake.kv.get(`meter:${m}:runs`))).toBe(runs + 1);
    expect(Number(fake.kv.get(`meter:${m}:gbSeconds`)) - 501).toBeLessThan(0.05);
  });
});

describe('the page, the agent and the MCP tool agree', () => {
  it('the public week: same counts and keys', async () => {
    const page = (await call('check', {})).answer;
    const tool = JSON.parse(await mod.queueCheckAction({}, { principal: { accountId: fake.me } }));
    expect([tool.tickets, tool.firstQueue, tool.secondQueue, tool.missing, tool.countedTwice]).toEqual([page.total, page.first, page.second, page.missing.length, page.twice.length]);
    expect(tool.missingKeys).toEqual(page.missing);
    expect(tool.countedTwiceKeys).toEqual(page.twice);
  });
  it('round 39: with no input the agent runs the first screen, the XWiki release, and every prompt about it says so', async () => {
    const tool = JSON.parse(await mod.queueCheckAction({}, { principal: { accountId: fake.me } }));
    expect(tool.scope).toMatch(/^XWiki 16\.10\.0: its 90 fixed tickets/);
    expect(tool.missing).toBe(3);
    expect([...tool.missingKeys].sort()).toEqual(['XWIKI-22484', 'XWIKI-22627', 'XWIKI-22649']);
    expect(tool.firstRule).toBe('component = "Development Issues only"');
    const fsx = await import('node:fs');
    const pathx = await import('node:path');
    const root = pathx.join(__dirname, '..');
    const manifest = fsx.readFileSync(pathx.join(root, 'manifest.yml'), 'utf8');
    const skill = fsx.readFileSync(pathx.join(root, 'skills/check-two-queue-rules/SKILL.md'), 'utf8');
    const judges = fsx.readFileSync(pathx.join(root, 'JUDGES.md'), 'utf8');
    for (const [name, text] of [['manifest.yml', manifest], ['SKILL.md', skill], ['JUDGES.md', judges]] as const) {
      const lines = text.split('\n').filter((l) => /no scope|no input|Leave empty|With neither/i.test(l));
      expect(lines.length, name).toBeGreaterThan(0);
      for (const l of lines) {
        expect(l, name).not.toMatch(/Hadoop/);
        if (/no scope|no input|Leave empty|With neither/i.test(l) && !/sprint, for owner rules/.test(l)) expect(l, name).toMatch(/XWiki/);
      }
    }
  });
  it('live filters: same counts and keys', async () => {
    sprintProject();
    const page = (await call('check', liveInput())).answer;
    const tool = JSON.parse(await mod.queueCheckAction({ scope: 'project = LIVE', firstFilterId: '1', secondFilterId: '2' }, { principal: { accountId: fake.me } }));
    expect([tool.tickets, tool.missing, tool.countedTwice]).toEqual([12, 4, 4]);
    expect(tool.missingKeys).toEqual(page.missing);
    expect(tool.countedTwiceKeys).toEqual(page.twice);
  });
  it('a saved check run by the agent gives the same line as the page', async () => {
    const saved = await call('saveCheck', { name: 'Sprint 4', keep: 'first' });
    const page = await call('runCheck', { id: saved.check.id });
    const tool = JSON.parse(await mod.runSavedAction({ name: 'sprint 4' }, { principal: { accountId: fake.me } }));
    expect(tool.line).toBe(page.run.line);
    expect(tool.pass).toBe(false);
  });
});

describe('the sample tickets, added to an empty project the person made', () => {
  const empty = (key = 'TRY') => fake.projects.set(key, { id: '7', key });
  it('refuses a project that already holds tickets, and writes nothing to it', async () => {
    sprintProject('LIVE');
    const before = fake.issues.length;
    const r = await call('createSample', { projectKey: 'LIVE' });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/empty/);
    expect(fake.issues.length).toBe(before);
    expect(fake.calls.filter((c) => c.method !== 'GET' && c.path !== '/rest/api/3/search/jql')).toEqual([]);
  });
  it('refuses with no project, or one that does not exist', async () => {
    expect((await call('createSample', {})).ok).toBe(false);
    expect((await call('createSample', { projectKey: 'NOPE' })).ok).toBe(false);
    expect(fake.issues).toHaveLength(0);
  });
  it('adds the week of Hadoop tickets with their real components as labels, and two filters on labels; the check finds the same tickets missing as the public week', async () => {
    empty();
    const r = await call('createSample', { projectKey: 'TRY' });
    expect(r.ok).toBe(true);
    expect(r.sample.projectKey).toBe('TRY');
    const made = fake.issues.filter((i) => i.fields.project === 'TRY');
    expect(made).toHaveLength(HADOOP_WEEK.tickets.length);
    made.forEach((t, n) => expect([...(t.fields.labels as string[])].sort()).toEqual([...HADOOP_WEEK.tickets[n].components].sort()));
    expect(r.sample.filters.map((f: any) => f.jql)).toEqual(['project = TRY AND labels = common', 'project = TRY AND labels != common']);
    expect(r.sample.filters.map((f: any) => f.name)).toEqual(['TRY common', 'TRY every other label']);
    const [f1, f2] = r.sample.filters;
    const a = await call('check', { scope: { source: 'live', jql: 'project = TRY' }, first: { kind: 'filter', id: f1.id }, second: { kind: 'filter', id: f2.id } });
    const pub = await call('check', { scope: { source: 'public', set: 'hadoop' }, first: { kind: 'typed', jql: SAMPLE_PAIR.first }, second: { kind: 'typed', jql: SAMPLE_PAIR.second } });
    expect(a.answer.missing.length).toBe(pub.answer.missing.length);
    expect(a.answer.missing.length).toBeGreaterThan(0);
    const keys = made.map((t) => t.key);
    expect(a.answer.missing.map((k: string) => HADOOP_WEEK.tickets[keys.indexOf(k)].key).sort()).toEqual([...pub.answer.missing].sort());
  });
  it('needs no administrator: anyone who may make tickets in the project may add it', async () => {
    empty();
    fake.isAdmin = false;
    expect((await call('createSample', { projectKey: 'TRY' })).ok).toBe(true);
  });
  it('a second press adds nothing more, and a sample in another project is refused while one exists', async () => {
    empty(); empty('TRY2');
    await call('createSample', { projectKey: 'TRY' });
    const n = fake.issues.length;
    expect((await call('createSample', { projectKey: 'TRY' })).ok).toBe(true);
    expect(fake.issues.length).toBe(n);
    expect((await call('createSample', { projectKey: 'TRY2' })).ok).toBe(false);
    expect(fake.issues.filter((i) => i.fields.project === 'TRY2')).toHaveLength(0);
  });
  it('a proposed rule may be written only into a filter the sample made', async () => {
    sprintProject(); empty();
    await call('createSample', { projectKey: 'TRY' });
    expect((await call('applyToSampleFilter', { id: '1', jql: 'x' })).ok).toBe(false);
    expect(fake.filters.get('1')!.jql).toBe('project = LIVE AND assignee is not EMPTY');
    const st = await call('getState');
    const second = st.sample.filters.find((f: any) => f.role === 'second');
    expect((await call('applyToSampleFilter', { id: second.id, jql: 'project = TRY AND labels != common OR labels is EMPTY' })).ok).toBe(true);
  });
  it('remove deletes only the tickets and filters in its own ledger; the project, a ticket someone added, a renamed ticket and a filter that lost its mark stay', async () => {
    sprintProject(); empty();
    const r = await call('createSample', { projectKey: 'TRY' });
    const mine = fake.issues.filter((i) => i.fields.project === 'TRY');
    fake.issues.push({ id: '9999', key: 'TRY-99', fields: { project: 'TRY', summary: 'A real ticket', labels: [] } });
    mine[0].fields.summary = 'Someone renamed this';
    fake.filters.get(r.sample.filters[0].id)!.description = 'someone changed this';
    const gone = await call('removeSample');
    expect(gone.ok).toBe(true);
    expect(fake.projects.has('TRY')).toBe(true);
    expect(fake.issues.some((i) => i.key === 'TRY-99')).toBe(true);
    expect(fake.issues.some((i) => i.id === mine[0].id)).toBe(true);
    expect(fake.issues.filter((i) => i.fields.project === 'TRY')).toHaveLength(2);
    expect(fake.filters.has(r.sample.filters[0].id)).toBe(true);
    expect(fake.filters.has(r.sample.filters[1].id)).toBe(false);
    expect(fake.issues.filter((i) => i.fields.project === 'LIVE')).toHaveLength(12);
    expect(gone.line).toMatch(/9 work items|10 items|9 /);
    expect(gone.gone).toBe(false);
  });
  it('when Jira will not let the person delete work items, it removes the filters, keeps its record, and says how to finish: move the project to the trash', async () => {
    sprintProject(); empty();
    const r = await call('createSample', { projectKey: 'TRY' });
    fake.deleteIssueStatus = 403;
    const first = await call('removeSample');
    expect(first.ok).toBe(true);
    expect(first.gone).toBe(false);
    expect(r.sample.filters.every((f: any) => !fake.filters.has(f.id))).toBe(true);
    expect(fake.issues.filter((i) => i.fields.project === 'TRY')).toHaveLength(10);
    expect(first.line).toMatch(/Jira does not let you delete work items in project TRY/);
    expect(first.line).toMatch(/Spaces \(Projects on some sites\), the \.\.\. menu beside TRY, Move to trash/);
    expect((await call('getState')).sample?.projectKey).toBe('TRY');
    // the person moves the project to the trash; the next press finds every ticket gone and forgets the sample
    fake.issues = fake.issues.filter((i) => i.fields.project !== 'TRY');
    const second = await call('removeSample');
    expect(second.gone).toBe(true);
    expect((await call('getState')).sample ?? null).toBe(null);
  });
  it('when removal is refused, the person can let go of the sample: nothing is deleted or written, the keys are named, and a new sample can go into another empty project', async () => {
    sprintProject(); empty();
    await call('createSample', { projectKey: 'TRY' });
    fake.deleteIssueStatus = 403;
    const refused = await call('removeSample');
    expect(refused.canRelease).toBe(true);
    const keys = fake.issues.filter((i) => i.fields.project === 'TRY').map((i) => i.key);
    fake.calls = [];
    const let_go = await call('releaseSample');
    expect(let_go.ok).toBe(true);
    expect(fake.calls.every((c) => c.method === 'GET')).toBe(true);
    expect(fake.issues.filter((i) => i.fields.project === 'TRY')).toHaveLength(10);
    expect(let_go.line).toMatch(/^The app no longer tracks the sample in project TRY\. Its 10 tickets stay in Jira/);
    for (const k of keys) expect(let_go.line).toContain(k);
    expect(let_go.line).toContain('project = TRY AND summary ~ "Public ticket"');
    expect((await call('getState')).sample ?? null).toBe(null);
    empty('NEXT');
    fake.deleteIssueStatus = 0;
    const again = await call('createSample', { projectKey: 'NEXT' });
    expect(again.ok).toBe(true);
    expect(fake.issues.filter((i) => i.fields.project === 'NEXT')).toHaveLength(10);
  });
  it('letting go is offered only when Jira refused a delete, and needs a sample', async () => {
    sprintProject(); empty();
    expect((await call('releaseSample')).ok).toBe(false);
    await call('createSample', { projectKey: 'TRY' });
    const gone = await call('removeSample');
    expect(gone.gone).toBe(true);
    expect(gone.canRelease).toBe(false);
  });
  it('a sample made by version 6 is removed too: its filters carry the older mark', async () => {
    sprintProject(); empty();
    const r = await call('createSample', { projectKey: 'TRY' });
    for (const f of r.sample.filters) fake.filters.get(f.id)!.description = 'Made by the Between Queues sample (cg-sample).';
    const gone = await call('removeSample');
    expect(gone.gone).toBe(true);
    expect(r.sample.filters.every((f: any) => !fake.filters.has(f.id))).toBe(true);
  });
});

describe('one click: scan my saved filters for queue pairs', () => {
  it('finds the pair meant to split one project, drops the pair that is not, and gives the repair, read as the person', async () => {
    sprintProject();
    fake.filters.set('3', { id: '3', name: 'Elsewhere', jql: 'project = OTHER AND assignee is EMPTY' });
    fake.filters.set('4', { id: '4', name: 'My work', jql: 'project = LIVE AND assignee = currentUser()' });
    fake.filters.set('5', { id: '5', name: "Everyone else's work", jql: 'project = LIVE AND assignee != currentUser()' });
    const r = await call('scanPairs');
    expect(r.ok).toBe(true);
    expect(r.pairs).toHaveLength(1); // "Assigned" and "Estimated" read two fields: not two halves of one project
    expect(r.pairs[0]).toMatchObject({ scope: 'project = LIVE', first: { kind: 'filter', id: '4' }, second: { kind: 'filter', id: '5' }, changed: 'second' });
    expect(r.pairs[0].repair).toBe('project = LIVE AND (assignee != currentUser() OR assignee is EMPTY)');
    expect(r.pairs[0].why).toMatch(/assignee is empty reaches neither/);
    expect(fake.calls.every((c) => c.who === 'user')).toBe(true);
    const c = await call('check', { scope: { source: 'live', jql: r.pairs[0].scope }, first: r.pairs[0].first, second: r.pairs[0].second });
    expect(c.answer.headline).toBe('12 tickets. 7 missing. 0 in both queues.');
  });
});

describe('the first screen opens on your own filters when they leak', () => {
  it('opens on the pair that loses the most tickets, counted as the person', async () => {
    sprintProject();
    fake.filters.set('4', { id: '4', name: 'My work', jql: 'project = LIVE AND assignee = currentUser()' });
    fake.filters.set('5', { id: '5', name: "Everyone else's work", jql: 'project = LIVE AND assignee != currentUser()' });
    fake.calls = [];
    const r = await call('opening');
    expect(r.ok).toBe(true);
    expect(r.open.input).toMatchObject({ scope: { source: 'live', jql: 'project = LIVE' }, first: { kind: 'filter', id: '4' }, second: { kind: 'filter', id: '5' } });
    expect(r.open.answer.headline).toBe('12 tickets. 7 missing. 0 in both queues.');
    expect(r.checked).toBe(1);
    expect(fake.calls.every((c) => c.who === 'user')).toBe(true);
  });
  it('a site with no saved filters, or none that leak, opens on the public example', async () => {
    sprintProject();
    fake.filters.clear();
    expect((await call('opening')).open).toBeNull();
    fake.filters.set('4', { id: '4', name: 'Mine', jql: 'project = LIVE AND assignee = currentUser()' });
    fake.filters.set('5', { id: '5', name: 'Not mine', jql: 'project = LIVE AND (assignee != currentUser() OR assignee is EMPTY)' });
    const r = await call('opening');
    expect(r.pairs).toBe(1);
    expect(r.open).toBeNull();
  });
  it('stops checking pairs when the time is spent', async () => {
    sprintProject();
    fake.filters.set('4', { id: '4', name: 'My work', jql: 'project = LIVE AND assignee = currentUser()' });
    fake.filters.set('5', { id: '5', name: "Everyone else's work", jql: 'project = LIVE AND assignee != currentUser()' });
    let t = 0;
    const r = await (mod as any).openingFor('user', {}, () => (t += 10_000));
    expect(r.checked).toBe(0);
    expect(r.open).toBeNull();
  });
});

describe('the guard: a filter edit runs the saved checks that read it, at once', () => {
  const guard = (ev: unknown) => (mod as any).guardFilter('', ev);
  const edit = (id: string) => ({ eventType: 'avi:jira:updated:filter', filter: { id, name: fake.filters.get(id)?.name, jql: fake.filters.get(id)?.jql }, atlassianId: 'acct-7' });
  it('an edit that keeps the split whole passes, and one that breaks it fails by key, names the filter, and lists the kinds of ticket not made yet', async () => {
    sprintProject();
    await call('saveCheck', { ...liveInput(), keep: 'first', name: 'split' });
    fake.filters.get('2')!.jql = 'project = LIVE AND assignee is EMPTY';
    expect(await guard(edit('2'))).toMatchObject({ checked: 1, warned: 0 });
    let list = (await call('getState')).checks;
    expect(list[0].watch).toMatchObject({ pass: true, guard: { filterId: '2', filterName: 'Estimated', future: [] } });
    expect(typeof list[0].watch.guard.by).toBe('string');
    fake.filters.get('2')!.jql = 'project = LIVE AND "Story point estimate" is not EMPTY';
    fake.calls = [];
    expect(await guard(edit('2'))).toMatchObject({ checked: 1, warned: 1 });
    list = (await call('getState')).checks;
    expect(list[0].watch.pass).toBe(false);
    expect(list[0].watch.change).toMatchObject({ side: 'second', to: 'project = LIVE AND "Story point estimate" is not EMPTY' });
    expect(list[0].watch.guard.future.some((f: string) => f.endsWith('in neither queue'))).toBe(true);
    expect(fake.calls.filter((c) => c.path.includes('/search/jql')).length).toBeGreaterThan(0);
    expect(fake.calls.filter((c) => c.path.includes('/search/jql')).every((c) => c.who === 'app')).toBe(true);
  });
  it("a private filter, as Jira makes them: the guard uses the rule the event carries, and the daily run the rules the person last read", async () => {
    sprintProject();
    await call('saveCheck', { ...liveInput(), keep: 'first', name: 'split' });
    fake.privateFilters = true;
    // the person repairs filter 2; the event holds the new rule, while the app cannot read the private filter itself
    fake.filters.get('2')!.jql = 'project = LIVE AND assignee is EMPTY';
    expect(await guard(edit('2'))).toMatchObject({ checked: 1, warned: 0 });
    expect((await call('getState')).checks[0].watch.pass).toBe(true);
    // the person edits it back to leak
    fake.filters.get('2')!.jql = 'project = LIVE AND "Story point estimate" is not EMPTY';
    expect(await guard(edit('2'))).toMatchObject({ checked: 1, warned: 1 });
    let list = (await call('getState')).checks;
    expect(list[0].watch).toMatchObject({ pass: false, failed: 8 });
    expect(list[0].watch.change).toMatchObject({ side: 'second', to: 'project = LIVE AND "Story point estimate" is not EMPTY' });
    // the daily run: still private, so it reads the rule the last event gave, not "could not read"
    await (mod as any).watchAll('');
    list = (await call('getState')).checks;
    expect(list[0].watch).toMatchObject({ pass: false, failed: 8 });
  });
  it("skips the app's own write, and a filter no saved check reads", async () => {
    sprintProject();
    await call('saveCheck', { ...liveInput(), keep: 'first', name: 'split' });
    expect(await guard({ ...edit('2'), selfGenerated: true })).toMatchObject({ checked: 0, self: true });
    expect(await guard({ eventType: 'avi:jira:updated:filter', filter: { id: '999', name: 'x', jql: 'project = X' } })).toMatchObject({ checked: 0 });
    expect((await call('getState')).checks[0].watch).toBeUndefined();
  });
  it('the manifest subscribes to the filter edit event with the scopes Forge names for it', async () => {
    const { readFileSync } = await import('node:fs');
    const m = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    expect(m).toMatch(/events:\s*\n\s*- avi:jira:updated:filter\s*\n\s*- avi:jira:deleted:filter/);
    expect(m).toContain('handler: index.filterGuardHandler');
    for (const sc of ['read:filter:jira', 'read:jql:jira']) expect(m).toContain(`- ${sc}`);
  });
});

// a service desk with two regional team queues: used by the desk tests and the daily watch tests
const desk = () => {
  // 6 open requests and 1 done; two regional team queues, one for maintenance, plus the catch all and a personal queue
  const rows: [string, string | null, string, string][] = [['FAC-1', 'AMER', 'Unresolved', 'Other'], ['FAC-2', 'EMEA', 'Unresolved', 'Other'], ['FAC-3', null, 'Unresolved', 'Maintenance'],
    ['FAC-4', null, 'Unresolved', 'Other'], ['FAC-5', null, 'Unresolved', 'Other'], ['FAC-6', 'AMER', 'Unresolved', 'Maintenance'], ['FAC-7', null, 'Done', 'Other']];
  rows.forEach(([key, region, resolution, type], n) => fake.issues.push({ id: String(700 + n), key, fields: { project: 'FAC', region, resolution, issuetype: type } }));
  fake.desks = [{ id: '5', projectKey: 'FAC', projectName: 'Facilities', queues: [
    { id: '41', name: 'All open', jql: 'project = FAC AND resolution = Unresolved ORDER BY "Time to resolution" ASC' },
    { id: '42', name: 'Assigned to me', jql: 'project = FAC AND assignee = currentUser() AND resolution = Unresolved' },
    { id: '48', name: 'AMER Team', jql: 'project = FAC AND resolution = Unresolved AND region = AMER' },
    { id: '49', name: 'EMEA Team', jql: 'project = FAC AND resolution = Unresolved AND region = EMEA' },
    { id: '240', name: 'Maintenance Requests', jql: 'project = FAC AND resolution = Unresolved AND issuetype = Maintenance' },
  ] }];
};

describe('round 39: the watch runs once a day, on the fair use meter', () => {
  const month = async () => (await import('@cg/kit')).monthKey(new Date());
  const useUp = async () => { fake.kv.set(`meter:${await month()}:gbSeconds`, 501); };
  const NOT_RUN = "Not run: this site's monthly fair use is used up. It runs again next month.";
  it('the manifest runs the watch once a day', async () => {
    const { readFileSync } = await import('node:fs');
    const m = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    expect(m).toMatch(/function: watchFn\s*\n\s*interval: day\b/);
    expect(m).not.toMatch(/interval: hour/);
  });
  it('the not run words come from one constant', async () => {
    expect((await import('../server/core')).NOT_RUN).toBe(NOT_RUN);
  });
  it('past the cap the daily watch makes 0 Jira calls and writes the not run line on each saved check and service desk', async () => {
    sprintProject();
    await call('saveCheck', { ...liveInput(), keep: 'first', name: 'split' });
    desk();
    expect((await call('saveDesk', { serviceDeskId: '5' })).ok).toBe(true);
    await useUp();
    fake.calls = [];
    const w = await (mod as any).watchAll('');
    expect(fake.calls).toHaveLength(0);
    expect(w).toMatchObject({ checked: 0, notRun: 2 });
    const st = await call('getState');
    expect(st.checks[0].watch).toMatchObject({ pass: null, failed: 0, line: NOT_RUN });
    expect(st.desks[0].last).toMatchObject({ how: 'daily', pass: null, line: NOT_RUN });
  });
  it('past the cap the filter edit run makes 0 Jira calls and writes the not run line on the checks that read the filter', async () => {
    sprintProject();
    await call('saveCheck', { ...liveInput(), keep: 'first', name: 'split' });
    await useUp();
    fake.calls = [];
    const r = await (mod as any).guardFilter('', { eventType: 'avi:jira:updated:filter', filter: { id: '2', name: 'Estimated', jql: 'project = LIVE AND assignee is EMPTY' }, atlassianId: 'acct-7' });
    expect(fake.calls).toHaveLength(0);
    expect(r).toMatchObject({ checked: 0, notRun: 1 });
    const st = await call('getState');
    expect(st.checks[0].watch).toMatchObject({ pass: null, line: NOT_RUN, guard: { filterId: '2', filterName: 'Estimated' } });
  });
  it('a run of the daily watch is marked daily; a filter edit run is not', async () => {
    sprintProject();
    await call('saveCheck', { ...liveInput(), keep: 'first', name: 'split' });
    await (mod as any).watchAll('');
    expect((await call('getState')).checks[0].watch.daily).toBe(true);
    await (mod as any).guardFilter('', { eventType: 'avi:jira:updated:filter', filter: { id: '2', name: 'Estimated', jql: 'project = LIVE AND assignee is EMPTY' } });
    expect((await call('getState')).checks[0].watch.daily).toBeUndefined();
  });
  it('under the cap both runs do the work and charge the meter', async () => {
    sprintProject();
    await call('saveCheck', { ...liveInput(), keep: 'first', name: 'split' });
    const m = await month();
    const runs0 = Number(fake.kv.get(`meter:${m}:runs`) ?? 0);
    expect(await (mod as any).watchAll('')).toMatchObject({ checked: 1 });
    expect(await (mod as any).guardFilter('', { eventType: 'avi:jira:updated:filter', filter: { id: '2', name: 'Estimated', jql: 'project = LIVE AND assignee is EMPTY' } })).toMatchObject({ checked: 1 });
    expect(Number(fake.kv.get(`meter:${m}:runs`))).toBe(runs0 + 2);
    // the run count proves both charged; the time can be 0 ms in a fast test, so the GB s only has to be stored
    expect(typeof fake.kv.get(`meter:${m}:gbSeconds`)).toBe('number');
  });
});

describe('the daily watch re-runs every saved check', () => {
  const watch = () => (mod as any).watchAll('');
  it('flags a check that fails after a filter edit, by key and with the rule change since it last passed', async () => {
    sprintProject();
    const saved = await call('saveCheck', { ...liveInput(), keep: 'first', name: 'split' });
    expect(saved.ok).toBe(true);
    fake.filters.get('2')!.jql = 'project = LIVE AND assignee is EMPTY';
    fake.calls = [];
    let w = await watch();
    expect(w.checked).toBe(1);
    expect(fake.calls.every((c) => c.who === 'app')).toBe(true);
    let list = (await call('getState')).checks;
    expect(list[0].watch).toMatchObject({ pass: true, failed: 0 });
    fake.filters.get('2')!.jql = 'project = LIVE AND "Story point estimate" is not EMPTY';
    w = await watch();
    list = (await call('getState')).checks;
    expect(list[0].watch).toMatchObject({ pass: false, failed: 8 });
    // the keys it names are only tickets the person saw and saved in the check, never any other ticket the app can read
    const remembered = new Set(list[0].cases.map((x: { key: string }) => x.key));
    expect(list[0].watch.failing).toHaveLength(8);
    expect(list[0].watch.failing.every((f: { key: string }) => remembered.has(f.key))).toBe(true);
    expect(JSON.stringify(list[0].watch).match(/LIVE-\d+/g)!.every((k: string) => remembered.has(k))).toBe(true);
    expect(list[0].watch.line).toMatch(/^Failed\. 8 of \d+ remembered tickets are in the wrong place: LIVE-/);
    // what changed since the last daily pass: the second rule, word for word
    expect(list[0].watch.change).toMatchObject({ side: 'second', from: 'project = LIVE AND assignee is EMPTY', to: 'project = LIVE AND "Story point estimate" is not EMPTY' });
    expect(list[0].watch.lastPassed.rules.second).toBe('project = LIVE AND assignee is EMPTY');
  });
  it('a pass keeps no keys and no change', async () => {
    sprintProject();
    await call('saveCheck', { ...liveInput(), keep: 'first', name: 'split' });
    fake.filters.get('2')!.jql = 'project = LIVE AND assignee is EMPTY';
    await watch();
    const list = (await call('getState')).checks;
    expect(list[0].watch.failing).toEqual([]);
    expect(list[0].watch.change).toBeUndefined();
  });
  it('an unreadable filter is "could not check", never a pass', async () => {
    sprintProject();
    await call('saveCheck', { ...liveInput(), keep: 'first', name: 'split' });
    // Jira sends the delete event; after it, no remembered rule stands in for the filter
    fake.filters.delete('2');
    await (mod as any).guardFilter('', { eventType: 'avi:jira:deleted:filter', filter: { id: '2', name: 'Estimated' } });
    expect((await call('getState')).checks[0].watch).toMatchObject({ pass: null, guard: { deleted: true } });
    await watch();
    const list = (await call('getState')).checks;
    expect(list[0].watch.pass).toBe(null);
  });
  it('names a ticket made after the save that falls between the queues, only if the owner may see it', async () => {
    sprintProject();
    await call('saveCheck', { ...liveInput(), keep: 'first', name: 'split' });
    // two new tickets with no owner and no estimate: in neither queue; the owner may not see the second
    fake.issues.push({ id: '901', key: 'LIVE-99', fields: { project: 'LIVE', assignee: null, 'story points': null } });
    fake.issues.push({ id: '902', key: 'LIVE-98', fields: { project: 'LIVE', assignee: null, 'story points': null } });
    fake.hidden.add('LIVE-98');
    await watch();
    const w = (await call('getState')).checks[0].watch;
    expect(w.newGaps).toEqual([{ key: 'LIVE-99', got: 'neither' }]);
    expect(w.pass).toBe(false);
    expect(w.line).toMatch(/LIVE-99/);
    expect(JSON.stringify([...fake.kv.values()])).not.toContain('LIVE-98');
  });
  it('when Jira will not say who may see the new tickets, none is named, and the card says to run it yourself', async () => {
    sprintProject();
    await call('saveCheck', { ...liveInput(), keep: 'first', name: 'split' });
    fake.issues.push({ id: '901', key: 'LIVE-99', fields: { project: 'LIVE', assignee: null, 'story points': null } });
    fake.permStatus = 403;
    await watch();
    const w = (await call('getState')).checks[0].watch;
    expect(w.newGaps ?? []).toEqual([]);
    expect(w.newUnchecked).toBe(true);
    expect(JSON.stringify([...fake.kv.values()])).not.toContain('LIVE-99');
  });
  it('watches every owner, and forgets an owner with no checks left', async () => {
    const a = await call('saveCheck', { keep: 'first', name: 'one' }, 'acct-1');
    await call('saveCheck', { keep: 'first', name: 'two' }, 'acct-2');
    expect((await watch()).checked).toBe(2);
    await call('deleteCheck', { id: a.check.id }, 'acct-1');
    expect((await watch()).checked).toBe(1);
    expect(fake.kv.get('bq:owners')).toEqual(['acct-2']);
  });
});

describe('write the repair into your own filter, with a confirm step and one-click undo', () => {
  const mine = (key = 'LIVE') => ({ scope: { source: 'live', jql: `project = ${key}` }, first: { kind: 'typed', jql: 'assignee = currentUser()' }, second: { kind: 'filter', id: '7' } });
  const setUp = () => {
    sprintProject();
    fake.filters.set('7', { id: '7', name: 'Everyone else', jql: 'project = LIVE AND assignee != currentUser() ORDER BY updated DESC', owner: fake.me });
  };
  it('writes the exact rule the person confirmed, keeps ORDER BY, reads it back, counts again: 0 missing', async () => {
    setUp();
    const prev = await call('repair', { ...mine(), keep: 'first' });
    const r = await call('writeRepair', { ...mine(), keep: 'first', confirm: prev.fix.secondFull });
    expect(r.ok).not.toBe(false);
    expect(fake.filters.get('7')!.jql).toBe('project = LIVE AND (assignee != currentUser() OR assignee is EMPTY) ORDER BY updated DESC');
    expect(r.written.stored).toBe(fake.filters.get('7')!.jql);
    expect(r.written.old).toBe('project = LIVE AND assignee != currentUser() ORDER BY updated DESC');
    expect(r.after.missing).toEqual([]);
    expect(fake.calls.filter((c) => c.method === 'PUT').every((c) => c.who === 'user')).toBe(true);
  });
  it('undo puts the old text back, once, and the leak returns', async () => {
    setUp();
    const prev = await call('repair', { ...mine(), keep: 'first' });
    const r = await call('writeRepair', { ...mine(), keep: 'first', confirm: prev.fix.secondFull });
    expect((await call('getState')).undo.map((u: any) => u.id)).toEqual([r.written.id]);
    const u = await call('undoRepair', { id: r.written.id });
    expect(fake.filters.get('7')!.jql).toBe('project = LIVE AND assignee != currentUser() ORDER BY updated DESC');
    expect(u.restored.filterId).toBe('7');
    expect((await call('getState')).undo).toEqual([]);
    expect((await call('undoRepair', { id: r.written.id })).ok).toBe(false);
    expect((await call('check', mine())).answer.missing).toHaveLength(7);
  });
  it('writes nothing when the confirmed text is not the server\'s own repair', async () => {
    setUp();
    const r = await call('writeRepair', { ...mine(), keep: 'first', confirm: 'project = LIVE' });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/Preview the repair again/);
    expect(fake.filters.get('7')!.jql).toContain('ORDER BY updated DESC');
    expect(fake.calls.some((c) => c.method === 'PUT')).toBe(false);
  });
  it('a filter someone else owns: Jira refuses, its words are shown, nothing is kept to undo', async () => {
    setUp();
    fake.filters.get('7')!.owner = 'acct-2';
    const prev = await call('repair', { ...mine(), keep: 'first' });
    const r = await call('writeRepair', { ...mine(), keep: 'first', confirm: prev.fix.secondFull });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/Only the owner of this filter can change it/);
    expect((await call('getState')).undo).toEqual([]);
  });
  it('undo leaves a filter alone when it changed after the repair', async () => {
    setUp();
    const prev = await call('repair', { ...mine(), keep: 'first' });
    const r = await call('writeRepair', { ...mine(), keep: 'first', confirm: prev.fix.secondFull });
    fake.filters.get('7')!.jql = 'project = LIVE AND labels = later';
    const u = await call('undoRepair', { id: r.written.id });
    expect(u.ok).toBe(false);
    expect(u.error).toMatch(/changed after the repair/);
    expect(fake.filters.get('7')!.jql).toBe('project = LIVE AND labels = later');
  });
  it('undo records are per person: another person cannot use mine', async () => {
    setUp();
    const prev = await call('repair', { ...mine(), keep: 'first' });
    const r = await call('writeRepair', { ...mine(), keep: 'first', confirm: prev.fix.secondFull });
    expect((await call('undoRepair', { id: r.written.id }, 'acct-9')).ok).toBe(false);
    expect((await call('getState', {}, 'acct-9')).undo).toEqual([]);
  });
  it('a typed rule, a queue or the public sprint is not written: the reason is given', async () => {
    setUp();
    const typed = await call('writeRepair', { ...mine(), second: { kind: 'typed', jql: 'assignee != currentUser()' }, keep: 'first', confirm: 'x' });
    expect(typed.error).toMatch(/typed rule/);
    const pub = await call('writeRepair', { keep: 'first', confirm: 'x' });
    expect(pub.error).toMatch(/your own site/);
    expect(fake.calls.some((c) => c.method === 'PUT')).toBe(false);
  });
});

describe('a queue set: three to six queues that must cover one scope', () => {
  const THREE = ['component = common', 'component in (build, security, util)', 'component not in (common, build, security, util)'];
  it('on the public week, names the tickets in no queue', async () => {
    const r = await call('checkSet', { scope: { source: 'public', set: 'hadoop' }, queues: THREE.map((jql) => ({ kind: 'typed', jql })) });
    expect(r.ok).toBe(true);
    expect(r.set.line).toBe('10 tickets. 4 missing. 0 in more than one queue.');
    expect(r.set.queues.map((q: { count: number }) => q.count)).toEqual([2, 3, 1]);
    expect(r.set.missing).toEqual(['HADOOP-16295', 'HADOOP-16296', 'HADOOP-16297', 'HADOOP-16300']);
  });
  it('the set repair is tested first: the "everything else" queue changes, and the 4 tickets now reach one queue', async () => {
    const r = await call('repairSet', { scope: { source: 'public', set: 'hadoop' }, queues: THREE.map((jql) => ({ kind: 'typed', jql })) });
    expect(r.ok).toBe(true);
    expect(r.repair.fix).toMatchObject({ ok: true, changed: 2 });
    expect(r.repair.before.line).toBe('10 tickets. 4 missing. 0 in more than one queue.');
    expect(r.repair.after.line).toBe('10 tickets. 0 missing. 0 in more than one queue.');
    expect(r.repair.name).toBe('Queue 3');
  });
  it('on a live project, reads each queue in Jira as the person and names tickets in more than one, with the queues', async () => {
    sprintProject('LIVE');
    const r = await call('checkSet', { scope: { source: 'live', jql: 'project = LIVE' }, queues: [{ kind: 'filter', id: '1' }, { kind: 'filter', id: '2' }, { kind: 'typed', jql: 'assignee is EMPTY AND "Story point estimate" is EMPTY' }] });
    expect(r.ok).toBe(true);
    const s4 = PUBLIC_SPRINTS.find((s) => s.sprintId === 4)!;
    const both = s4.tickets.map((t, n) => ({ t, key: `LIVE-${n + 1}` })).filter((x) => x.t.assigned && x.t.points !== null).map((x) => x.key);
    expect(r.set.missing).toEqual([]);
    expect(r.set.several.map((x: { key: string }) => x.key).sort()).toEqual(both.sort());
    expect(r.set.several[0].queues).toEqual(['filter "Assigned"', 'filter "Estimated"']);
    expect(r.set.complete).toBe(true);
  });
  it('fewer than three queues, or more than six, is refused with the reason', async () => {
    const r = await call('checkSet', { scope: { source: 'public' }, queues: [{ kind: 'typed', jql: 'component = common' }, { kind: 'typed', jql: 'component != common' }] });
    expect(r.set.complete).toBe(false);
    expect(r.set.line).toMatch(/3 to 6 queues/);
  });
});

describe('the repair preview picks the likely right queue', () => {
  it('with no queue named, keeps the one that names what it takes and gives the reason', async () => {
    const r = await call('repair', { scope: { source: 'public' }, first: { kind: 'typed', jql: 'component != common' }, second: { kind: 'typed', jql: 'component = common' } });
    expect(r.keep).toBe('second');
    expect(r.why).toMatch(/first.*component/);
    expect(r.fix.first).toBe('component != common OR component is EMPTY');
  });
  it('a queue the person names is kept as named', async () => {
    const r = await call('repair', { scope: { source: 'public' }, first: { kind: 'typed', jql: 'component != common' }, second: { kind: 'typed', jql: 'component = common' }, keep: 'first' });
    expect(r.keep).toBe('first');
  });
});

describe('the usual fix trap compares the usual quick fix with the repair, on the public week of tickets', () => {
  it('common work or any bug, and the rest: as written 3 missing; the usual fix puts HADOOP-16300 in both queues; the repair puts every ticket in one queue; no Jira call', async () => {
    const r = await call('quickCompare');
    expect(r.first).toBe('component = common OR issuetype = Bug');
    expect(r.second).toBe('component != common AND issuetype != Bug');
    expect(r.asWritten.line).toBe('10 tickets. 3 missing. 0 in both queues.');
    expect(r.asWritten.missing).toEqual(['HADOOP-16295', 'HADOOP-16296', 'HADOOP-16297']);
    expect(r.quick.rule).toBe('component != common AND issuetype != Bug OR component is EMPTY OR issuetype is EMPTY');
    expect(r.quick.line).toBe('10 tickets. 0 missing. 1 in both queues.');
    expect(r.quick.both).toEqual(['HADOOP-16300']);
    expect(r.repair.rule).toBe('(component != common OR component is EMPTY) AND issuetype != Bug');
    expect(r.repair.line).toBe('10 tickets. 0 missing. 0 in both queues.');
    expect(fake.calls).toHaveLength(0);
  });
  it('a second trap, equal weight: list the other components by name; HADOOP-16303 has two, so it is in both queues, and a component made next month would reach neither', async () => {
    const r = await call('quickCompare');
    expect(r.listed.first).toBe('component = common');
    expect(r.listed.second).toBe('component in (build, "fs/s3", security, test, util)');
    expect(r.listed.asWritten.line).toBe('10 tickets. 4 missing. 1 in both queues.');
    expect(r.listed.asWritten.both).toEqual(['HADOOP-16303']);
    expect(r.listed.future.neither).toContain('component another component');
    expect(r.listed.future.both.length).toBeGreaterThan(0);
    expect(r.listed.repair.rule).toBe('component != common OR component is EMPTY');
    expect(r.listed.repair.line).toBe('10 tickets. 0 missing. 0 in both queues.');
  });
  it('the same pair can be opened as a check on the public tickets', async () => {
    const r = await call('check', { scope: { source: 'public', set: 'hadoop' }, first: { kind: 'typed', jql: 'component = common OR issuetype = Bug' }, second: { kind: 'typed', jql: 'component != common AND issuetype != Bug' } });
    expect(r.answer.headline).toBe('10 tickets. 3 missing. 0 in both queues.');
    expect(r.answer.values['HADOOP-16300']).toEqual({ Component: 'none', 'Work type': 'Bug' });
  });
});

describe('a pair opened from the scan', () => {
  it('opens with the queue the scan would change second, so the default repair changes that queue and not the other', async () => {
    const { scanOpen } = await import('../static/page/src/words');
    const mine = { kind: 'filter' as const, id: '1', name: 'BQ my work' };
    const rest = { kind: 'filter' as const, id: '2', name: "BQ everyone else's work" };
    const swapped = scanOpen({ scope: 'project = BQ', first: rest, second: mine, changed: 'first' });
    expect(swapped.first).toEqual(mine);
    expect(swapped.second).toEqual(rest);
    expect(swapped.scope).toEqual({ source: 'live', jql: 'project = BQ', label: 'project = BQ' });
    const kept = scanOpen({ scope: 'project = BQ', first: mine, second: rest, changed: 'second' });
    expect(kept.first).toEqual(mine);
    expect(kept.second).toEqual(rest);
  });
});

describe('the rule change shown when the daily check fails', () => {
  it('marks only the words that changed, on both lines', async () => {
    const { wordDiff } = await import('../static/page/src/words');
    const d = wordDiff('project = BQ AND (assignee != currentUser() OR assignee is EMPTY)', 'project = BQ AND assignee != currentUser()');
    expect(d.from.filter((t) => t.gone).map((t) => t.w.trim()).join(' ')).toBe('( OR assignee is EMPTY )');
    expect(d.to.filter((t) => t.gone)).toEqual([]);
    expect(d.from.map((t) => t.w).join('')).toBe('project = BQ AND (assignee != currentUser() OR assignee is EMPTY)');
    expect(d.to.map((t) => t.w).join('')).toBe('project = BQ AND assignee != currentUser()');
  });
});

describe('a service desk: open requests that no team queue shows', () => {
  it('reads every queue as the person, skips the catch all and personal queues, and names the open requests in no team queue', async () => {
    desk();
    const r = await call('deskCoverage', { serviceDeskId: '5' });
    expect(r.ok).toBe(true);
    const c = r.coverage;
    expect(c.complete).toBe(true);
    expect(c.scope).toBe('project = FAC AND resolution = Unresolved');
    expect(c.open).toBe(6);
    expect(c.queues.map((q: any) => `${q.name} ${q.count}`)).toEqual(['AMER Team 2', 'EMEA Team 1', 'Maintenance Requests 2']);
    expect(c.skipped.map((q: any) => q.name)).toEqual(['All open', 'Assigned to me']);
    expect(c.none.sort()).toEqual(['FAC-4', 'FAC-5']);
    expect(c.line).toBe('6 open requests. 2 reach no team queue.');
    expect(fake.calls.filter((x) => x.path === '/rest/api/3/search/jql').every((x) => x.who === 'user')).toBe(true);
  });
  it('says so, and names nothing, when Jira does not answer a queue to the end', async () => {
    desk();
    fake.searchStatus = 503;
    const c = (await call('deskCoverage', { serviceDeskId: '5' })).coverage;
    expect(c.complete).toBe(false);
    expect(c.none).toEqual([]);
    expect(c.line).toMatch(/Not counted to the end/);
  });
  it('refuses a desk it cannot read', async () => {
    desk();
    expect((await call('deskCoverage', { serviceDeskId: '99' })).ok).toBe(false);
  });
  it('saves a desk as a check: it runs at once, and the daily run names a queue edit and the requests it drops', async () => {
    desk();
    const saved = await call('saveDesk', { serviceDeskId: '5' });
    expect(saved.ok).toBe(true);
    expect(saved.desk.last.how).toBe('saved');
    expect(saved.desk.last.pass).toBe(false);
    expect(saved.desk.last.line).toBe('Failed. 2 open requests reach no team queue: FAC-4, FAC-5.');
    expect((await call('getState')).desks.map((d: any) => d.desk)).toEqual(['Facilities']);
    // the desk adds the new queue the repair named, so every open request has a queue: the next run passes
    const rule = (await call('deskCoverage', { serviceDeskId: '5' })).coverage.repair.rule;
    fake.desks[0].queues.push({ id: '250', name: 'Not in any team queue', jql: `project = FAC AND resolution = Unresolved AND (${rule})` });
    const run = await call('runDesk', { id: saved.desk.id });
    expect(run.desk.last.pass).toBe(true);
    expect(run.desk.last.line).toBe('Passed. Every open request reaches a queue.');
    // someone edits the new queue so it drops requests with no region; the daily run, as the app, says so and names the edit
    fake.desks[0].queues[5].jql = 'project = FAC AND resolution = Unresolved AND region != AMER AND region != EMEA AND issuetype != Maintenance';
    await (mod as any).watchAll('');
    const after = (await call('getState')).desks[0].last;
    expect(after.how).toBe('daily');
    expect(after.pass).toBe(false);
    expect(after.none.sort()).toEqual(['FAC-4', 'FAC-5']);
    expect(after.changed.map((c: any) => c.name)).toEqual(['Not in any team queue']);
    expect(after.future).toContain('issuetype another value, region empty');
    expect((await call('deleteDesk', { id: saved.desk.id })).desks).toEqual([]);
  });
  it('adds one queue for every request no team queue takes, tests it in Jira on the same requests, and names the kinds not made yet', async () => {
    desk();
    const c = (await call('deskCoverage', { serviceDeskId: '5' })).coverage;
    const r = c.repair;
    expect(r.ok).toBe(true);
    // work type is never empty, so it needs no empty guard
    expect(r.rule).toBe('(region != AMER OR region is EMPTY) AND (region != EMEA OR region is EMPTY) AND issuetype != Maintenance');
    // read by Jira's own search, as the person: the new queue takes exactly FAC-4 and FAC-5, and no request a team queue takes
    expect(r.took.sort()).toEqual(['FAC-4', 'FAC-5']);
    expect(r.after).toEqual({ open: 6, none: 0, both: 0 });
    expect(r.line).toBe('With the new queue: 6 open requests. 0 are in no queue. 0 are in two queues.');
    expect(r.before).toContain('issuetype another value, region empty');
    expect(fake.calls.filter((x) => x.path === '/rest/api/3/search/jql').every((x) => x.who === 'user')).toBe(true);
  });
});

describe('round 39: past the monthly fair use every way in stops, with no Jira call', () => {
  const FULL = 'Monthly fair use reached. Counting resumes next month.';
  const month = async () => (await import('@cg/kit')).monthKey(new Date());
  const useUp = async () => { fake.kv.set(`meter:${await month()}:gbSeconds`, 501); };
  /** The manifest's functions and the export behind each. A new one fails this list until it is tried below. */
  const ENTRIES = ['watchHandler', 'filterGuardHandler', 'handler', 'queueCheckAction', 'savedChecksAction', 'runSavedAction'];
  it('every function of the manifest is one this block tries', async () => {
    const fs = await import('node:fs');
    const manifest = fs.readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    expect([...manifest.matchAll(/handler: index\.(\w+)/g)].map((m) => m[1]).sort()).toEqual([...ENTRIES].sort());
  });
  it('every screen call goes through the one gate in define: the server has no other resolver.define', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../server/index.ts', import.meta.url), 'utf8');
    expect(src.match(/resolver\.define\(/g)).toHaveLength(1);
  });
  it('past the cap every screen call is refused with the one line and no Jira call, except the short list that only shows, deletes or undoes', async () => {
    const free = (mod as any).PAST_CAP_OK as Record<string, string>;
    expect(Object.keys(free).sort()).toEqual(['deleteCheck', 'deleteDesk', 'getState', 'removeSample', 'setPrefs', 'undoRepair']);
    const names = Object.keys(fake.defs).filter((n) => !(n in free));
    expect(names.length).toBe(19);
    for (const name of names) {
      await useUp();
      sprintProject();
      fake.calls = [];
      const r = await call(name, { ...liveInput(), serviceDeskId: '3', id: 'x', name: 'split', projectKey: 'LIVE' });
      expect(r, name).toMatchObject({ ok: false, error: FULL });
      expect(fake.calls, name).toHaveLength(0);
    }
  });
  it('past the cap each Rovo action and MCP tool answers with the one line and no Jira call', async () => {
    for (const name of ['queueCheckAction', 'savedChecksAction', 'runSavedAction']) {
      await useUp();
      sprintProject();
      fake.calls = [];
      const out = await (mod as any)[name]({ name: 'split', scope: 'project = LIVE' }, { principal: { accountId: fake.me } });
      expect(out, name).toBe(`Not read. ${FULL}`);
      expect(fake.calls, name).toHaveLength(0);
    }
  });
  it('a refused Rovo call is counted as a run', async () => {
    await useUp();
    const m = await month();
    const runs0 = Number(fake.kv.get(`meter:${m}:runs`) ?? 0);
    await (mod as any).queueCheckAction({}, { principal: { accountId: fake.me } });
    expect(Number(fake.kv.get(`meter:${m}:runs`))).toBe(runs0 + 1);
  });
});

describe('round 39: a daily run that runs out of time goes on from where it stopped the next day', () => {
  // each step of the stood in clock is 7 s of the 20 s budget, so one run reaches only part of 5 saved checks
  const clock = () => { let t = 0; return () => { const v = t; t += 7000; return v; }; };
  const saveFive = async () => {
    sprintProject();
    for (const name of ['a', 'b', 'c', 'd', 'e']) await call('saveCheck', { ...liveInput(), keep: 'first', name });
  };
  const watchedNames = async () => (await call('getState')).checks.filter((c: any) => c.watch).map((c: any) => c.name).sort();
  it('the first run stops on the budget and says how many wait their turn', async () => {
    await saveFive();
    const r = await (mod as any).watchAll('', clock());
    expect(r.stopped).toBe(true);
    expect(r.checked).toBeLessThan(5);
    expect(r.waiting).toBe(5 - r.checked);
  });
  it('the next run starts with the first check the last one did not reach, so after enough runs every check has run', async () => {
    await saveFive();
    const first = await (mod as any).watchAll('', clock());
    const after1 = await watchedNames();
    expect(after1).toHaveLength(first.checked);
    await (mod as any).watchAll('', clock());
    const after2 = await watchedNames();
    // the second run reached checks the first did not
    expect(after2.length).toBeGreaterThan(after1.length);
    await (mod as any).watchAll('', clock());
    expect(await watchedNames()).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
  it('a run with time for everything checks every saved check and leaves none waiting', async () => {
    await saveFive();
    const r = await (mod as any).watchAll('', () => 0);
    expect(r).toMatchObject({ checked: 5, waiting: 0, stopped: false });
  });
});

describe('round 41: the daily run at scale, 200 saved checks from 10 people', () => {
  // each check costs 2.7 s on the stood in clock: the first daily run on the development site checked 3 in 8,135 ms
  const STEP = 2700;
  const clock = () => { let t = 0; return () => { const v = t; t += STEP; return v; }; };
  // one person may keep 20 saved checks (CHECK_CAP), so 10 people with 20 each make 200
  const people = Array.from({ length: 10 }, (_, i) => `acct-${i + 1}`);
  const namesOf = (p: number) => Array.from({ length: 20 }, (_, i) => `p${String(p + 1).padStart(2, '0')}-c${String(i + 1).padStart(2, '0')}`);
  // the run goes person by person in the order they first saved, and through each list newest first (a save goes on top)
  const order = people.flatMap((_, p) => [...namesOf(p)].reverse());
  const saveAll = async () => {
    sprintProject();
    for (let p = 0; p < people.length; p++) for (const name of namesOf(p)) await call('saveCheck', { ...liveInput(), keep: 'first', name }, people[p]);
  };
  const watched = async () => {
    const all = (await Promise.all(people.map((a) => call('getState', {}, a)))).flatMap((s: any) => s.checks);
    return new Set(all.filter((c: any) => c.watch?.daily).map((c: any) => c.name as string));
  };
  const reached = async (n: number) => { const w = await watched(); return order.filter((x) => w.has(x)).length === w.size && order.slice(0, n).every((x) => w.has(x)) && w.size === n; };
  it('200 saved checks are saved: 20 for each of 10 people', async () => {
    await saveAll();
    const lists = await Promise.all(people.map((a) => call('getState', {}, a)));
    expect(lists.map((s: any) => s.checks.length)).toEqual(Array(10).fill(20));
  });
  it('one run starts no new check after 20 seconds: 7 of 200 are checked and 193 wait', async () => {
    await saveAll();
    const r = await (mod as any).watchAll('', clock());
    expect(r).toMatchObject({ owners: 10, checked: 7, waiting: 193, stopped: true });
    // the 7th check starts at 18.9 s, inside the budget; the 8th would start at 21.6 s, so it waits for the next day
    expect(7 * STEP).toBeLessThanOrEqual(20_000);
    expect(8 * STEP).toBeGreaterThan(20_000);
    expect(await reached(7)).toBe(true);
  });
  it('each next run goes on in order from the first check the last run did not reach, with no repeats', async () => {
    await saveAll();
    for (let day = 1; day <= 6; day++) {
      const r = await (mod as any).watchAll('', clock());
      expect(r.checked, `day ${day}`).toBe(7);
      expect(await reached(7 * day), `day ${day}`).toBe(true);
    }
    // day 3 crossed from the first person's 20 checks to the second person's
    expect((await watched()).has('p02-c20')).toBe(true);
  });
  it('every one of the 200 has had its turn after 29 runs, and not after 28', async () => {
    await saveAll();
    for (let day = 1; day <= 28; day++) await (mod as any).watchAll('', clock());
    expect((await watched()).size).toBe(196);
    await (mod as any).watchAll('', clock());
    expect((await watched()).size).toBe(200);
  });
});

// The guard and the daily run read as the app, so a card can hold the words of a rule the person may no longer see.
describe('the words of a rule are shown only to a person who can still read it', () => {
  const guard = (ev: unknown) => (mod as any).guardFilter('', ev);
  const edit = (id: string, gone = false) => ({ eventType: `avi:jira:${gone ? 'deleted' : 'updated'}:filter`, filter: { id, name: fake.filters.get(id)?.name, jql: fake.filters.get(id)?.jql }, atlassianId: 'acct-7' });
  const SECRET = 'project = LIVE AND "Story point estimate" is not EMPTY';
  const broken = async () => {
    sprintProject();
    await call('saveCheck', { ...liveInput(), keep: 'first', name: 'split' });
    fake.filters.get('2')!.jql = 'project = LIVE AND assignee is EMPTY';
    await guard(edit('2'));
    fake.filters.get('2')!.jql = SECRET;
    await guard(edit('2'));
  };
  const card = async () => (await call('getState')).checks[0];
  it('control: a person who can read the filter sees what changed, and no card carries the remembered rules', async () => {
    await broken();
    const c = await card();
    expect(c.watch.change.to).toBe(SECRET);
    expect(c.known).toBeUndefined();
    expect(c.watch.rulesHidden).toBeUndefined();
  });
  it('after the filter is no longer shared with them, no rule words, no new filter name and no editor reach the page', async () => {
    await broken();
    fake.filters.get('2')!.name = 'Layoffs list';
    await guard(edit('2'));
    fake.unshared.add('2');
    const c = await card();
    for (const hidden of ['Story point estimate', 'Layoffs list']) expect(JSON.stringify(c)).not.toContain(hidden);
    expect(c.watch).toMatchObject({ pass: false, rulesHidden: true, guard: { filterName: 'Estimated', by: null, future: [] } });
    expect([c.watch.rules, c.watch.change, c.watch.lastPassed]).toEqual([undefined, undefined, undefined]);
  });
  it('a deleted filter keeps who deleted it, without any rule words', async () => {
    await broken();
    await guard(edit('2', true));
    fake.unshared.add('2');
    const c = await card();
    expect(JSON.stringify(c)).not.toContain('Story point estimate');
    expect(c.watch.guard).toMatchObject({ deleted: true, filterName: 'Estimated', future: [] });
  });
  it('past the monthly fair use Jira is not asked, so no rule words are shown', async () => {
    await broken();
    const { monthKey } = await import('@cg/kit');
    fake.kv.set(`meter:${monthKey(new Date())}:gbSeconds`, 501);
    fake.calls = [];
    const st = await call('getState');
    expect(st.fairUse.ok).toBe(false);
    expect(JSON.stringify(st.checks)).not.toContain('Story point estimate');
    expect(fake.calls.filter((c) => c.path.includes('/filter/'))).toHaveLength(0);
  });
});

describe('the queue rules of a saved service desk are shown only to a person who can still read them', () => {
  it('after they stop being an agent there, no queue rule and no kind of request reaches the page', async () => {
    desk();
    expect((await call('saveDesk', { serviceDeskId: '5' })).ok).toBe(true);
    const rule = fake.desks[0].queues[0].jql;
    const before = (await call('getState')).desks[0];
    expect(before.queues.length).toBeGreaterThan(0);
    expect(before.rulesHidden).toBeUndefined();
    fake.notAgent = true;
    const d = (await call('getState')).desks[0];
    expect(d).toMatchObject({ rulesHidden: true, queues: [] });
    expect([d.last.changed, d.last.future]).toEqual([[], []]);
    expect(JSON.stringify(d)).not.toContain(rule);
  });
});

// The Marketplace personal data question: only account ids may be stored. The editor's name is read when the card is shown.
describe('the filter editor: storage keeps the account id, never a name', () => {
  const guard = (ev: unknown) => (mod as any).guardFilter('', ev);
  const edit = (who?: string) => ({ eventType: 'avi:jira:updated:filter', filter: { id: '2', name: 'Estimated', jql: 'project = LIVE AND assignee is EMPTY' }, ...(who ? { atlassianId: who } : {}) });
  const stored = () => JSON.stringify([...fake.kv.values()]);
  const card = async () => (await call('getState')).checks[0];
  const edited = async (who?: string) => {
    sprintProject();
    await call('saveCheck', { ...liveInput(), keep: 'first', name: 'split' });
    fake.filters.get('2')!.jql = 'project = LIVE AND assignee is EMPTY';
    await guard(edit(who));
  };
  it('after a filter edit, storage holds the account id and no display name', async () => {
    await edited('acct-7');
    expect(stored()).not.toContain('Dana Editor');
    const rec = (fake.kv.get('bq:checks:acct-1') as any[])[0];
    expect(rec.watch.guard.byAccount).toBe('acct-7');
    expect('by' in rec.watch.guard).toBe(false);
  });
  it('the card still shows the editor by name, read as the app when the card is shown, and carries no account id', async () => {
    await edited('acct-7');
    fake.calls = [];
    const c = await card();
    expect(c.watch.guard.by).toBe('Dana Editor');
    expect(c.watch.guard.byAccount).toBeUndefined();
    const asked = fake.calls.filter((x) => x.path.startsWith('/rest/api/3/user?'));
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((x) => x.who === 'app')).toBe(true);
    expect(stored()).not.toContain('Dana Editor');
  });
  it('an editor Jira will not name shows as "someone on the site"; an edit with no account shows no editor', async () => {
    await edited('acct-gone');
    expect((await card()).watch.guard.by).toBe('someone on the site');
    await guard(edit());
    expect((await card()).watch.guard.by).toBeNull();
  });
  it('an old record that holds a name: the name never reaches the page, and the next write drops it from storage', async () => {
    await edited('acct-7');
    const list = fake.kv.get('bq:checks:acct-1') as any[];
    const { byAccount: _gone, ...rest } = list[0].watch.guard;
    list[0].watch.guard = { ...rest, by: 'Old Name' };
    fake.kv.set('bq:checks:acct-1', list);
    const c = await card();
    expect(JSON.stringify(c)).not.toContain('Old Name');
    expect(c.watch.guard.by).toBe('someone on the site');
    expect(stored()).toContain('Old Name');
    expect(await call('runCheck', { id: list[0].id })).toMatchObject({ ok: true });
    expect(stored()).not.toContain('Old Name');
  });
});
