// The pages of a PDF are drawn, and a file sent before is named at the first check.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harlowFiles } from '../../../packages/engines/in-good-order/fixtures/sample';

interface Fake { reporter: string | null; project: string; files: { id: string; name: string; bytes: Uint8Array }[]; props: Map<string, unknown> }
const { mem, issues, searches, visible, lag } = vi.hoisted(() => ({
  lag: { on: false },
  mem: new Map<string, unknown>(),
  issues: new Map<string, any>(),
  searches: [] as any[],
  visible: new Set<string>(),
}));
vi.mock('@forge/kvs', () => ({ kvs: { get: async (k: string) => mem.get(k), set: async (k: string, v: unknown) => void mem.set(k, v), delete: async (k: string) => void mem.delete(k) } }));
vi.mock('../src/graph', () => ({ handTo: async () => ({ handTo: null, couldNotRead: null }) }));
vi.mock('@forge/api', async (orig) => {
  const real: any = await orig();
  const answer = (status: number, body: unknown, bytes?: Uint8Array) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => bytes!.slice().buffer });
  const requestJira = async (r: any, init?: any) => {
    const path = String(r.value_ ?? r.value ?? r);
    let m = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\?fields=/);
    if (m) {
      const i = issues.get(m[1]) as Fake;
      return answer(200, { key: m[1], id: m[1], fields: { summary: m[1], project: { key: i.project }, labels: [], created: '2026-12-01T00:00:00Z', reporter: i.reporter ? { accountId: i.reporter } : null, attachment: i.files.map((f) => ({ id: f.id, filename: f.name, size: f.bytes.length, mimeType: 'x', created: '2026-12-01T00:00:00Z' })) } });
    }
    m = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/properties\/(.+)$/);
    if (m) {
      const i = issues.get(m[1]) as Fake;
      if (init?.method === 'PUT') { i.props.set(m[2], JSON.parse(init.body)); return answer(200, {}); }
      return i.props.has(m[2]) ? answer(200, { value: i.props.get(m[2]) }) : answer(404, {});
    }
    m = path.match(/^\/rest\/api\/3\/attachment\/content\/(.+)$/);
    if (m) for (const i of issues.values() as Iterable<Fake>) { const f = i.files.find((x) => x.id === m![1]); if (f) return answer(200, {}, f.bytes); }
    if (path === '/rest/api/3/search/jql') {
      const q = JSON.parse(init.body);
      searches.push(q);
      const project = q.jql.match(/project = "([^"]+)"/)?.[1];
      const reporter = q.jql.match(/reporter = "([^"]+)"/)?.[1];
      const not = q.jql.match(/key != "([^"]+)"/)?.[1];
      const found = [...(issues as Map<string, Fake>).entries()].filter(([k, i]) => (!project || i.project === project) && (!reporter || i.reporter === reporter) && k !== not);
      return answer(200, { issues: (lag.on ? [] : found).map(([key, i]) => ({ key, properties: Object.fromEntries([...i.props].filter(([p]) => q.properties.includes(p))) })) });
    }
    m = path.match(/^\/rest\/servicedeskapi\/request\/([A-Z]+-\d+)$/);
    if (m) return visible.has(m[1]) ? answer(200, {}) : answer(404, {});
    return answer(404, {});
  };
  const api = { asUser: () => ({ requestJira }), asApp: () => ({ requestJira }) };
  return { ...real, default: api, ...api };
});

import { runTests } from '../src/service';
import { handler } from '../src/resolvers';
import { blankPages } from '../static/ui/src/pages';
import { readFileSync } from 'node:fs';

const files = harlowFiles();
const bank = files.find((f) => f.name === 'bank-letter.pdf')!;
const address = files.find((f) => f.name === 'address-proof.pdf')!;
let n = 0;
function request(key: string, reporter: string | null, list: { name: string; bytes: Uint8Array }[], project = 'HM') {
  issues.set(key, { reporter, project, files: list.map((f) => ({ id: String(++n), name: f.name, bytes: f.bytes })), props: new Map() });
}
const call = (functionKey: string, payload: object, key: string) => handler({ call: { functionKey, payload }, context: { extension: { issue: { key } } } } as any, { principal: { accountId: 'agent' } } as any) as Promise<any>;
const file = (f: string) => readFileSync(`apps/in-good-order/${f}`, 'utf8').split(String.fromCharCode(13)).join('');

beforeEach(() => { mem.clear(); issues.clear(); searches.length = 0; visible.clear(); lag.on = false; });

describe('"seen before" does not wait for the Jira search to catch up', () => {
  it('names the earlier request at the first check, while the search still finds nothing', async () => {
    lag.on = true;
    request('HM-1', 'cust-a', [bank]);
    await runTests('HM-1');
    request('HM-2', 'cust-a', [bank]);
    const s: any = await runTests('HM-2');
    expect(s.seenBefore.map((x: any) => [x.key, x.name])).toEqual([['HM-1', 'bank-letter.pdf']]);
  });
  it('still says nothing about another customer', async () => {
    lag.on = true;
    request('HM-1', 'cust-a', [bank]);
    await runTests('HM-1');
    request('HM-2', 'cust-b', [bank]);
    const s: any = await runTests('HM-2');
    expect(s.seenBefore).toEqual([]);
    expect(JSON.stringify(issues.get('HM-2').props.get('cg.iggo.report'))).not.toContain('HM-1');
  });
  it('what is kept is a fingerprint and request keys: no account, no file name', async () => {
    request('HM-1', 'cust-a', [bank]);
    await runTests('HM-1');
    const kept = [...mem.entries()].filter(([k]) => k.startsWith('fp:'));
    expect(kept).toHaveLength(1);
    expect(kept[0][0]).toMatch(/^fp:HM:[0-9a-f]{64}$/);
    expect(kept[0][1]).toEqual(['HM-1']);
  });
});

describe('the pages of a PDF can be seen, with the blank one marked', () => {
  it('reads which pages the check found blank', () => {
    expect(blankPages({ results: [{ id: 'T4', status: 'pass', reason: 'Page 1 has text', page: 1 }, { id: 'T4', status: 'fail', reason: 'Page 2 is blank', page: 2 }] } as any)).toEqual([2]);
  });
  it('hands the screen the bytes of a PDF on this request only', async () => {
    request('HM-1', 'cust-a', [bank]);
    const got = await call('pdfBytes', { fileName: 'bank-letter.pdf' }, 'HM-1');
    expect(Buffer.from(got.base64, 'base64').subarray(0, 5).toString()).toBe('%PDF-');
    expect(await call('pdfBytes', { fileName: 'someone-elses.pdf' }, 'HM-1')).toEqual({ base64: null });
  });
  it('the file view shows them', () => {
    expect(file('static/ui/src/FileDetail.tsx')).toContain('<PdfPages');
  });
});
