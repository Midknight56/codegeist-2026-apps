// A customer says which document a photo is, and what is asked after acceptance.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { harlowFiles } from '../../../packages/engines/in-good-order/fixtures/sample';

const { mem, calls, state } = vi.hoisted(() => ({
  mem: new Map<string, unknown>(),
  calls: [] as { method: string; path: string }[],
  state: { names: [] as string[], files: {} as Record<string, string>, hidden: [] as string[], props: new Map<string, unknown>(), open: [] as any[] },
}));
vi.mock('@forge/kvs', () => ({ kvs: { get: async (k: string) => mem.get(k), set: async (k: string, v: unknown) => void mem.set(k, v), delete: async (k: string) => void mem.delete(k) } }));
vi.mock('../src/graph', () => ({ handTo: async () => ({ handTo: null, couldNotRead: null }) }));
vi.mock('@forge/api', async (orig) => {
  const real: any = await orig();
  const files = harlowFiles();
  const answer = (status: number, body: unknown, bytes?: Uint8Array) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => (bytes ?? new Uint8Array([1])).slice().buffer });
  const requestJira = async (r: any, init: any = {}) => {
    const path = String(r.value_ ?? r.value ?? r);
    const method = init.method ?? 'GET';
    calls.push({ method, path });
    const p = path.match(/\/issue\/([A-Z]+-\d+)\/properties\/(.+)$/);
    if (p) {
      if (method === 'PUT') { state.props.set(p[2], JSON.parse(init.body)); return answer(200, {}); }
      if (method === 'DELETE') { state.props.delete(p[2]); return answer(204, {}); }
      return state.props.has(p[2]) ? answer(200, { value: state.props.get(p[2]) }) : answer(404, {});
    }
    if (/\/issue\/[A-Z]+-\d+\?fields=/.test(path)) return answer(200, { key: 'HM-2', id: '1', fields: { summary: 'Open an account', project: { key: 'HM' }, labels: [], created: '2026-12-01T00:00:00Z', reporter: { accountId: 'cust-1' }, attachment: state.names.map((n, i) => ({ id: String(i + 1), filename: n, size: 100, mimeType: 'x', created: `2026-12-0${i + 1}T00:00:00Z` })) } });
    const c = path.match(/\/attachment\/content\/(\d+)$/);
    if (c) { const n = state.names[Number(c[1]) - 1]; return answer(200, {}, files.find((f) => f.name === (state.files[n] ?? n))!.bytes); }
    if (/\/rest\/servicedeskapi\/request\/[A-Z]+-\d+\/attachment/.test(path)) return answer(200, { values: state.names.map((n, i) => ({ filename: n, _links: { jiraRest: `https://x/rest/api/2/attachment/${i + 1}` } })).filter((a) => !state.hidden.includes(a.filename)), isLastPage: true });
    if (/\/rest\/servicedeskapi\/request\/[A-Z]+-\d+$/.test(path)) return answer(path.endsWith('HM-2') ? 200 : 404, {});
    if (path.endsWith('/search/jql')) return answer(200, { issues: String(init.body).includes('statusCategory') ? state.open : [] });
    return answer(404, {});
  };
  const client = { requestJira, requestTeamworkGraph: async () => answer(200, { data: {} }) };
  return { ...real, default: { asUser: () => client, asApp: () => client } };
});

import { checkReword } from '@cg/engine-in-good-order';
import { handler } from '../src/resolvers';
import { queueRows } from '../src/portal';
import { meter } from '../src/store';

const call = (functionKey: string, payload: object = {}, type = 'jira:issuePanel') =>
  handler({ call: { functionKey, payload }, context: { extension: { type, ...(type.includes('portal') ? { request: { key: 'HM-2' } } : { issue: { key: 'HM-2' } }) } } } as any, { principal: { accountId: 'cust-1' } } as any) as Promise<any>;
const PORTAL = 'jiraServiceManagement:portalRequestDetailPanel';
const file = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const downloads = () => calls.filter((c) => c.path.includes('/attachment/content/')).length;

beforeEach(() => {
  mem.clear();
  calls.length = 0;
  state.names = ['bank-letter.pdf', 'IMG_2231.jpg'];
  state.files = { 'IMG_2231.jpg': 'id-back.jpg' };
  state.hidden = [];
  state.props = new Map();
  state.open = [];
});

describe('a customer says which document a camera named photo is', () => {
  beforeEach(() => { state.names = ['IMG_2231.jpg']; });
  it('is offered the documents still waiting, for the files with no place', async () => {
    await call('testNow');
    const v = await call('portal', {}, PORTAL);
    expect(v.place.map((x: any) => x.file)).toEqual(['IMG_2231.jpg']);
    expect(v.place[0].choices.map((c: any) => c.name)).toContain('Photo ID');
  });
  it('their pick puts it there, with nothing read or charged again', async () => {
    await call('testNow');
    const v = await call('portal', {}, PORTAL);
    const slot = v.place[0].choices.find((c: any) => c.name === 'Photo ID').id;
    const used = (await meter.check()).usedRuns;
    calls.length = 0;
    const after = await call('portalPlace', { fileName: 'IMG_2231.jpg', slotId: slot }, PORTAL);
    expect(after.slots.find((s: any) => s.name === 'Photo ID').status).toBe('pass');
    expect(after.place).toEqual([]);
    expect(downloads()).toBe(0);
    expect((await meter.check()).usedRuns).toBe(used);
  });
  it('a file they may not see is neither listed nor movable', async () => {
    await call('testNow');
    state.hidden = ['IMG_2231.jpg'];
    expect((await call('portal', {}, PORTAL)).place).toEqual([]);
    await expect(call('portalPlace', { fileName: 'IMG_2231.jpg', slotId: 'photo-id' }, PORTAL)).rejects.toThrow('cannot be moved');
  });
  it('the screen asks the question', () => expect(file('static/ui/src/Portal.tsx')).toContain('Which document is'));
});

describe('an accepted request asks the customer for nothing', () => {
  it('after an agent marked it complete, even with an override', async () => {
    await call('testNow');
    state.props.set('cg.iggo.complete', { at: '2026-12-08T00:00:00Z', overridden: true });
    const v = await call('portal', {}, PORTAL);
    expect([v.accepted, v.message, v.place]).toEqual([true, null, []]);
    expect(file('static/ui/src/Portal.tsx')).toContain('v.accepted');
  });
});

describe('the rewording guard takes ordinary words', () => {
  const report: any = { files: [{ name: 'id-front.jpg', failures: [], verdict: 'fail' }], unsorted: [], notTested: 0, slots: [{ slotId: 'a', slotName: 'Photo ID', required: true, status: 'fail', file: 'id-front.jpg', reasons: ['Too blurred to read'], failures: [{ id: 'T5', status: 'fail', reason: 'Too blurred to read' }] }] };
  const ok = (t: string) => checkReword(t, report);
  it('"a clearer copy"', () => expect(ok('Please send a clearer copy of id-front.jpg, it is too blurred.')).toEqual({ ok: true }));
  it("the request's own key", () => expect(ok('About HM-12: please send id-front.jpg again, it is blurred.')).toEqual({ ok: true }));
  it('a numbered list', () => expect(ok('Please send again:\n1. id-front.jpg, which is blurred.')).toEqual({ ok: true }));
  it('but not a deadline nobody set', () => expect(ok('Send id-front.jpg within 5 days, it is blurred.').ok).toBe(false));
  it('and not a copy of another file', () => expect(ok('id-front.jpg is blurred and a duplicate.').ok).toBe(false));
  it('the agent is told to keep names as written', () => expect(file('skills/ask-once-for-what-is-missing/SKILL.md')).toContain('exactly as written, in any language'));
});

describe('a very long PDF does not run out of time', () => {
  it('stops at a page limit or a time limit and says so', () => {
    const pdf = file('../../packages/engines/in-good-order/src/pdf.ts');
    expect(pdf).toContain('MAX_PAGES_CHECKED = 200');
    expect(pdf).toContain('CHECK_TIME_MS = 10_000');
    expect(pdf).toContain('paintInlineImageXObject');
  });
});

describe('the queue holds a request with files nobody checked yet', () => {
  it('and says so', async () => {
    state.open = [{ key: 'HM-9', fields: { summary: 'New account', created: '2026-12-01T00:00:00Z', attachment: [{}, {}] }, properties: {} }];
    expect((await queueRows('HM')).map((r) => [r.key, r.line])).toEqual([['HM-9', '2 files, not checked yet.']]);
  });
});

describe('the screens', () => {
  const css = () => file('static/ui/src/styles.css');
  it('follow the dark setting and style their links', () => {
    expect(css()).toContain('html[data-color-mode="dark"]');
    expect(css()).toMatch(/\na \{[^}]*color: var\(--ink\)/);
    expect(file('static/ui/src/main.tsx')).toContain('theme');
  });
  it('an empty document is not a button', () => expect(file('static/ui/src/Panel.tsx')).toContain("const Box = sr?.file ? 'button' : 'div';"));
  it('a PDF says its pages instead of an empty box', () => expect(file('static/ui/src/Panel.tsx')).toContain('pagesOf('));
  it('a replaced file can still be opened', () => expect(file('static/ui/src/Panel.tsx')).toContain('Earlier versions'));
  it('an empty site is offered the project first, not a dead button', () => {
    expect(file('static/ui/src/Home.tsx')).toContain('data.projects.length > 0 || !data.canMakeSampleProject');
  });
});

describe('the guide', () => {
  it('says which request to stay on', () => expect(file('JUDGES.md')).toContain('Stay on that newest request'));
});

describe('a file the team kept internal never reaches the customer page', () => {
  // id-front.jpg fills a document and fails it; contract.pdf has no place and fails too
  beforeEach(() => { state.names = ['contract.pdf', 'id-front.jpg']; });
  it('control: the customer’s own failing file is named, with why', async () => {
    await call('testNow');
    const v = await call('portal', {}, PORTAL);
    for (const name of ['contract.pdf', 'id-front.jpg']) expect(JSON.stringify(v)).toContain(name);
    expect(v.slots.some((s: any) => s.status === 'fail')).toBe(true);
  });
  it('an internal file gives no name, no reason and no message; its document reads as being checked', async () => {
    await call('testNow');
    state.hidden = ['contract.pdf', 'id-front.jpg'];
    const v = await call('portal', {}, PORTAL);
    for (const hidden of ['contract.pdf', 'id-front', 'blurred', 'password']) expect(JSON.stringify(v)).not.toContain(hidden);
    expect(v.slots.some((s: any) => s.status === 'fail')).toBe(false);
    expect(v.slots.find((s: any) => s.status === 'check').why).toBe('Our team is checking this one');
  });
  it('an earlier file name the customer cannot see is not repeated to them', async () => {
    await call('testNow');
    const key = [...state.props.keys()].find((k) => (state.props.get(k) as any)?.report)!;
    (state.props.get(key) as any).seenBefore = [{ file: 'contract.pdf', name: 'fraud-check-note.pdf', key: 'HM-2', at: '2026-12-01T00:00:00Z' }];
    const v = await call('portal', {}, PORTAL);
    expect(JSON.stringify(v)).not.toContain('fraud-check-note');
  });
});

