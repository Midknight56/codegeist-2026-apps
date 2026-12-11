// "Seen before" across requests: a file with the same fingerprint on another request of the same
// customer is named, with where and when. Nothing about another customer's request reaches this one. Written first.
// Jira is a fake that really applies the search clauses it is given, so a search that forgot the customer would leak and fail here.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harlowFiles } from '../../../packages/engines/in-good-order/fixtures/sample';

interface Fake { reporter: string | null; project: string; files: { id: string; name: string; bytes: Uint8Array }[]; props: Map<string, unknown> }
const { mem, issues, searches, visible } = vi.hoisted(() => ({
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
      return answer(200, { issues: found.map(([key, i]) => ({ key, properties: Object.fromEntries([...i.props].filter(([p]) => q.properties.includes(p))) })) });
    }
    // the files the customer may see: here, all of the request's own
    m = path.match(/^\/rest\/servicedeskapi\/request\/([A-Z]+-\d+)\/attachment/);
    if (m) return answer(200, { values: (issues.get(m[1]) as Fake).files.map((f) => ({ filename: f.name, _links: { jiraRest: `https://x/rest/api/2/attachment/${f.id}` } })), isLastPage: true });
    m = path.match(/^\/rest\/servicedeskapi\/request\/([A-Z]+-\d+)$/);
    if (m) return visible.has(m[1]) ? answer(200, {}) : answer(404, {});
    return answer(404, {});
  };
  const api = { asUser: () => ({ requestJira }), asApp: () => ({ requestJira }) };
  return { ...real, default: api, ...api };
});

import { runTests } from '../src/service';
import { portalView } from '../src/portal';
import { documentsStatus } from '../src/actions';

const files = harlowFiles();
const bank = files.find((f) => f.name === 'bank-letter.pdf')!;
const address = files.find((f) => f.name === 'address-proof.pdf')!;
let n = 0;
function request(key: string, reporter: string | null, list: { name: string; bytes: Uint8Array }[], project = 'HM') {
  issues.set(key, { reporter, project, files: list.map((f) => ({ id: String(++n), name: f.name, bytes: f.bytes })), props: new Map() });
}
const infos = (s: any) => s.report.files.flatMap((f: any) => f.infos.map((i: string) => `${f.name}|${i}`));
const seenLines = (s: any) => infos(s).filter((x: string) => x.includes('Seen before'));
const day = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

beforeEach(() => { mem.clear(); issues.clear(); searches.length = 0; visible.clear(); });

describe('the same customer sends the same file again', () => {
  it('is named with where and when, and fails nothing', async () => {
    request('HM-1', 'cust-a', [bank]);
    await runTests('HM-1');
    request('HM-2', 'cust-a', [{ name: 'letter-again.pdf', bytes: bank.bytes }]);
    const s: any = await runTests('HM-2');
    expect(seenLines(s)).toEqual([`letter-again.pdf|Seen before: 'bank-letter.pdf' on HM-1, checked ${day}`]);
    expect(s.seenBefore).toEqual([{ file: 'letter-again.pdf', name: 'bank-letter.pdf', key: 'HM-1', at: expect.any(String) }]);
    // the note adds no failure: the file fails only for what is wrong with it
    expect(s.report.files[0].failures.map((f: any) => f.id)).not.toContain('T7');
  });
  it('the agent is told too', async () => {
    request('HM-1', 'cust-a', [bank]);
    await runTests('HM-1');
    request('HM-2', 'cust-a', [bank]);
    await runTests('HM-2');
    expect(await documentsStatus({ issueKey: 'HM-2' })).toContain(`on HM-1, checked ${day}`);
  });
  it('the same file twice on one request still fails as before', async () => {
    request('HM-1', 'cust-a', [address, { name: 'copy.pdf', bytes: address.bytes }]);
    const s: any = await runTests('HM-1');
    expect(s.report.files[1].failures.map((f: any) => f.reason)).toContain("The same file as 'address-proof.pdf'");
  });
});

describe('nothing about another customer leaks', () => {
  it('a different customer with the same file is not matched, not mentioned, not even searched', async () => {
    request('HM-1', 'cust-a', [bank]);
    await runTests('HM-1');
    request('HM-2', 'cust-b', [bank]);
    const s: any = await runTests('HM-2');
    expect(seenLines(s)).toEqual([]);
    expect(s.seenBefore).toEqual([]);
    expect(JSON.stringify(issues.get('HM-2').props.get('cg.iggo.report'))).not.toContain('HM-1');
    expect(searches.at(-1).jql).toContain('reporter = "cust-b"');
    expect(await documentsStatus({ issueKey: 'HM-2' })).not.toContain('HM-1');
  });
  it('stays inside one service project', async () => {
    request('HR-1', 'cust-a', [bank], 'HR');
    await runTests('HR-1');
    request('HM-2', 'cust-a', [bank]);
    expect(seenLines(await runTests('HM-2'))).toEqual([]);
  });
  it('with no reporter nothing is searched', async () => {
    request('HM-1', null, [bank]);
    await runTests('HM-1');
    expect(searches).toEqual([]);
  });
  it('a reporter that is not an account id never reaches the search words', async () => {
    request('HM-1', 'x" OR reporter != "y', [bank]);
    await runTests('HM-1');
    expect(searches).toEqual([]);
  });
});

describe('the customer page', () => {
  it('names only earlier requests this viewer may see', async () => {
    request('HM-1', 'cust-a', [bank]);
    await runTests('HM-1');
    request('HM-2', 'cust-a', [bank]);
    await runTests('HM-2');
    visible.add('HM-2');
    expect((await portalView('HM-2')).seenBefore).toEqual([]);
    visible.add('HM-1');
    expect((await portalView('HM-2')).seenBefore).toEqual([`You sent 'bank-letter.pdf' before, on HM-1 (${day}).`]);
  });
});
