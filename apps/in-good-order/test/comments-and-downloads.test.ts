// Who reads a comment, a file that cannot be downloaded, the template message and files seen before.
// Jira is a small fake behind @forge/api that records every call, so each test sees what the app really asks for.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { harlowFiles } from '../../../packages/engines/in-good-order/fixtures/sample';

interface Call { method: string; path: string; body?: any }
const { mem, calls, state } = vi.hoisted(() => ({
  mem: new Map<string, unknown>(),
  calls: [] as { method: string; path: string; body?: any }[],
  state: { service: true, commentStatus: 201, downloadFails: false, requestTypeId: '12' as string | null, props: new Map<string, unknown>(), queue: [] as any[] },
}));
vi.mock('@forge/kvs', () => ({ kvs: { get: async (k: string) => mem.get(k), set: async (k: string, v: unknown) => void mem.set(k, v), delete: async (k: string) => void mem.delete(k) } }));
vi.mock('../src/graph', () => ({ handTo: async () => ({ handTo: null, couldNotRead: null }) }));
vi.mock('@forge/api', async (orig) => {
  const real: any = await orig();
  const files = harlowFiles();
  const answer = (status: number, body: unknown, bytes?: Uint8Array) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => bytes!.slice().buffer });
  const requestJira = async (r: any, init: any = {}) => {
    const path = String(r.value_ ?? r.value ?? r);
    const method = init.method ?? 'GET';
    calls.push({ method, path, body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined });
    if (/\/rest\/servicedeskapi\/request\/[^/]+\/comment$/.test(path)) return answer(state.service ? state.commentStatus : 404, {});
    if (/\/rest\/servicedeskapi\/request\/[A-Z]+-\d+$/.test(path)) return state.service && state.requestTypeId ? answer(200, { requestTypeId: state.requestTypeId }) : answer(404, {});
    if (path.endsWith('/comment')) return answer(201, {});
    let m = path.match(/\/issue\/([A-Z]+-\d+)\/properties\/(.+)$/);
    if (m) {
      const k = `${m[1]} ${m[2]}`;
      if (method === 'PUT') { state.props.set(k, JSON.parse(init.body)); return answer(200, {}); }
      if (method === 'DELETE') { state.props.delete(k); return answer(204, {}); }
      return state.props.has(k) ? answer(200, { value: state.props.get(k) }) : answer(404, {});
    }
    m = path.match(/\/issue\/([A-Z]+-\d+)\?fields=/);
    if (m) return answer(200, { key: m[1], id: '1', fields: { summary: 'Open an account', project: { key: m[1].split('-')[0] }, labels: [], created: '2026-12-01T00:00:00Z', reporter: { accountId: 'cust-1' }, attachment: files.map((f, i) => ({ id: String(i + 1), filename: f.name, size: f.bytes.length, mimeType: 'x', created: '2026-12-01T00:00:00Z' })) } });
    m = path.match(/\/attachment\/content\/(\d+)$/);
    if (m) return state.downloadFails && m[1] === '1' ? answer(500, {}) : answer(200, {}, files[Number(m[1]) - 1].bytes);
    if (path.endsWith('/search/jql')) return answer(200, { issues: state.queue });
    if (path.includes('/mypermissions')) return answer(200, { permissions: { ADMINISTER: { havePermission: true }, ADMINISTER_PROJECTS: { havePermission: true } } });
    return answer(404, {});
  };
  const client = { requestJira, requestTeamworkGraph: async () => answer(200, { data: {} }) };
  return { ...real, default: { asUser: () => client, asApp: () => client } };
});

import { handler } from '../src/resolvers';
import { sameCustomerRequests } from '../src/jira';
import { getSlots, saveSlots } from '../src/store';

const call = (functionKey: string, payload: object = {}, extension: object = { issue: { key: 'HM-2' } }) =>
  handler({ call: { functionKey, payload }, context: { extension } } as any, { principal: { accountId: 'agent-1' } } as any) as Promise<any>;
const comments = () => calls.filter((c) => c.method === 'POST' && c.path.endsWith('/comment'));
const slot = (name: string) => ({ id: name.toLowerCase().replace(/\W+/g, '-'), name, required: true, kinds: ['pdf', 'image'] as ('pdf' | 'image')[], keywords: [] });

beforeEach(() => {
  mem.clear();
  calls.length = 0;
  Object.assign(state, { service: true, commentStatus: 201, downloadFails: false, requestTypeId: '12', props: new Map(), queue: [] });
});

describe('who can read a comment the app writes (a customer reads public ones)', () => {
  it('the message to the customer is public', async () => {
    await call('sendMessage', { text: 'Please send these again' });
    expect(comments().map((c) => [c.path, c.body.public])).toEqual([['/rest/servicedeskapi/request/HM-2/comment', true]]);
  });
  it('an override reason is an internal note', async () => {
    await call('testNow');
    calls.length = 0;
    await call('markComplete', { overrideReason: 'The branch manager saw the originals' });
    expect(comments().map((c) => c.body.public)).toEqual([false]);
    expect(comments()[0].body.body).toContain('The branch manager saw the originals');
  });
  it('on a work item that is not a service request, the plain comment is used', async () => {
    state.service = false;
    await call('sendMessage', { text: 'Please send these again' });
    expect(comments().map((c) => c.path)).toEqual(['/rest/servicedeskapi/request/HM-2/comment', '/rest/api/3/issue/HM-2/comment']);
  });
  it('a refusal for an internal note never turns into a public comment', async () => {
    await call('testNow');
    calls.length = 0;
    state.commentStatus = 403;
    await expect(call('markComplete', { overrideReason: 'The branch manager saw the originals' })).rejects.toThrow('403');
    expect(comments().length).toBe(1);
  });
});

describe('a file that cannot be downloaded', () => {
  it('is said to be unread, not too large', async () => {
    state.downloadFails = true;
    const s = await call('testNow');
    const all = JSON.stringify(s.report.files[0]);
    expect(all).toContain('could not be downloaded');
    expect(all).not.toMatch(/too large/i);
  });
});

describe('going back to the template message', () => {
  it('removes the property instead of writing null into it', async () => {
    await call('useTemplateMessage');
    expect(calls.some((c) => c.method === 'DELETE' && c.path.endsWith('/properties/cg.iggo.message'))).toBe(true);
    expect(calls.some((c) => c.method === 'PUT' && c.path.endsWith('/properties/cg.iggo.message'))).toBe(false);
  });
});

describe('files seen before', () => {
  it('are looked for in the customer\'s newest requests', async () => {
    await sameCustomerRequests('HM', 'cust-1', 'HM-2', 'cg.iggo.report');
    expect(calls[0].body.jql).toMatch(/ORDER BY created DESC$/);
  });
});

describe('the waiting list', () => {
  const report = (status: string) => ({ report: { slots: [{ required: true, status, slotName: 'Bank letter', reasons: [], failures: [] }], files: [] } });
  it('is the queue project\'s own, read in one search with no call for each request', async () => {
    state.queue = [
      { key: 'HM-1', fields: { summary: 'Waits', created: '2026-12-01T00:00:00Z' }, properties: { 'cg.iggo.report': report('fail') } },
      { key: 'HM-3', fields: { summary: 'Done already', created: '2026-12-01T00:00:00Z' }, properties: { 'cg.iggo.report': report('fail'), 'cg.iggo.complete': { at: 'x' } } },
      { key: 'HM-4', fields: { summary: 'Never checked', created: '2026-12-01T00:00:00Z' }, properties: {} },
    ];
    const out = await call('queue', {}, { project: { key: 'HM' } });
    expect(out.rows.map((r: any) => r.key)).toEqual(['HM-1']);
    expect(calls.filter((c) => c.path.endsWith('/search/jql')).map((c) => c.body.jql)).toEqual([expect.stringMatching(/^project = "HM" /)]);
    expect(calls.some((c) => /\/issue\//.test(c.path))).toBe(false);
  });
});

describe('a document list for each request type', () => {
  it('wins over the project\'s list, which wins over the default', async () => {
    await saveSlots('HM', [slot('Any request')]);
    await saveSlots('HM', [slot('New account only')], '12');
    expect((await getSlots('HM', false, [], '12')).slots.map((s) => s.name)).toEqual(['New account only']);
    expect((await getSlots('HM', false, [], '99')).slots.map((s) => s.name)).toEqual(['Any request']);
    expect((await getSlots('XX', false, [], '12')).source).toBe('default');
  });
  it('is the one a request is checked against', async () => {
    await saveSlots('HM', [slot('New account only')], '12');
    const s = await call('testNow');
    expect(s.report.slots.map((x: any) => x.slotName)).toEqual(['New account only']);
    expect(s.slotSource).toBe('type');
  });
  it('is set by an admin of the project, and an empty one goes back to the project\'s list', async () => {
    await call('saveSlots', { projectKey: 'HM', requestTypeId: '12', slots: [slot('Proof')] });
    expect(mem.has('slots:HM:12')).toBe(true);
    await call('saveSlots', { projectKey: 'HM', requestTypeId: '12', slots: [] });
    expect(mem.has('slots:HM:12')).toBe(false);
  });
});

describe('the screens', () => {
  const src = (f: string) => readFileSync(new URL(`../static/ui/src/${f}`, import.meta.url), 'utf8');
  it('hold no button that can never be pressed', () => {
    expect(src('Panel.tsx')).not.toContain('>Reword<');
    expect(src('Admin.tsx')).not.toContain('Propose from a page');
  });
  it('show a file\'s checks in words, with no codes and no raw numbers', () => {
    const f = src('FileDetail.tsx');
    expect(f).not.toContain('Object.entries(r.data)');
    expect(f).not.toContain('{r.id} {NAMES');
  });
  it('ask for the file size limit in MB', () => {
    expect(src('Admin.tsx')).toContain('(MB)');
    expect(src('Admin.tsx')).not.toContain('(bytes)');
  });
  it('keep a waiting proposal on the first load of the settings', () => {
    expect(src('Admin.tsx')).toMatch(/const d2 = [^\n]+\n\s*setData\(d2\);/);
  });
  it('call only a later save "a sign, not proof"', () => {
    expect(src('Panel.tsx')).toContain("info.startsWith('Saved again') ? ' This is a sign, not proof.' : ''");
    expect(src('Panel.tsx')).not.toContain("{state.completed ? 'Documents complete' : 'Documents complete'}");
  });
  it('use the app\'s own icon', () => {
    const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    expect(manifest).not.toContain('issue-panel-icon.svg');
    expect(manifest.match(/icon: resource:ui;icon\.svg/g)?.length).toBe(3);
    expect(readFileSync(new URL('../static/ui/public/icon.svg', import.meta.url), 'utf8')).toContain('<svg');
  });
});

describe('the request waits: a rule an admin can put on a workflow step', () => {
  const manifest = () => readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  it('lets a request move only when its documents are marked complete', () => {
    expect(manifest()).toMatch(/jira:workflowValidator:\n    - key: iggo-documents-complete\n(      .+\n)+?      expression: "issue\.properties\['cg\.iggo\.complete'\] != null \|\| /);
    expect(manifest()).toContain('errorMessage: "The documents are not complete. Open the Documents panel on this request."');
  });
  it('takes the complete mark away when changed files no longer pass, and keeps it for the files it was given for', async () => {
    state.props.set('HM-2 cg.iggo.complete', { at: 'x', overridden: false });
    await call('testNow');
    expect(state.props.has('HM-2 cg.iggo.complete')).toBe(false);
    state.props.set('HM-2 cg.iggo.complete', { at: 'x', overridden: true });
    await call('testNow');
    expect(state.props.has('HM-2 cg.iggo.complete')).toBe(true);
  });
});
