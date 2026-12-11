// A new photo of a page the same customer already sent is pointed out.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harlowFiles } from '../../../packages/engines/in-good-order/fixtures/sample';

const { mem, state } = vi.hoisted(() => ({ mem: new Map<string, unknown>(), state: { earlier: null as any, bytes: new Uint8Array(), props: new Map<string, unknown>() } }));
vi.mock('@forge/kvs', () => ({ kvs: { get: async (k: string) => mem.get(k), set: async (k: string, v: unknown) => void mem.set(k, v), delete: async (k: string) => void mem.delete(k) } }));
vi.mock('../src/graph', () => ({ handTo: async () => ({ handTo: null, couldNotRead: null }) }));
vi.mock('@forge/api', async (orig) => {
  const real: any = await orig();
  const answer = (status: number, body: unknown, bytes?: Uint8Array) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => (bytes ?? new Uint8Array()).slice().buffer });
  const requestJira = async (r: any, init: any = {}) => {
    const path = String(r.value_ ?? r.value ?? r);
    const p = path.match(/\/properties\/(.+)$/);
    if (p) {
      if (init.method === 'PUT') { state.props.set(p[1], JSON.parse(init.body)); return answer(200, {}); }
      return state.props.has(p[1]) ? answer(200, { value: state.props.get(p[1]) }) : answer(404, {});
    }
    if (/\/issue\/[A-Z]+-\d+\?fields=/.test(path)) return answer(200, { key: 'HM-2', id: '1', fields: { summary: 'Open an account', project: { key: 'HM' }, labels: [], created: '2026-12-02T00:00:00Z', reporter: { accountId: 'cust-1' }, attachment: [{ id: '1', filename: 'passport.jpg', size: state.bytes.length, mimeType: 'image/jpeg', created: '2026-12-02T00:00:00Z' }] } });
    if (path.endsWith('/search/jql')) return answer(200, { issues: state.earlier ? [{ key: 'HM-1', fields: {}, properties: { 'cg.iggo.report': state.earlier } }] : [] });
    if (path.includes('/attachment/content/')) return answer(200, {}, state.bytes);
    return answer(404, {});
  };
  const client = { requestJira, requestTeamworkGraph: async () => answer(200, { data: {} }) };
  return { ...real, default: { asUser: () => client, asApp: () => client } };
});

import { handler } from '../src/resolvers';

const run = () => handler({ call: { functionKey: 'testNow', payload: {} }, context: { extension: { issue: { key: 'HM-2' } } } } as any, { principal: { accountId: 'agent-1' } } as any) as Promise<any>;
const stored = (phash: string, sha256: string) => ({ testedAt: '2026-11-20T10:00:00.000Z', report: { files: [{ name: 'old-passport.jpg', sha256, phash }], slots: [], unsorted: [], notTested: 0 }, attachmentIds: ['9'] });

beforeEach(() => { mem.clear(); state.props = new Map(); state.earlier = null; state.bytes = harlowFiles().find((f) => f.name === 'id-back.jpg')!.bytes; });

describe('a new photo of a page already sent', () => {
  it('is pointed out to the agent, and fails nothing', async () => {
    const first = await run();
    const hash = first.report.files[0].phash;
    expect(hash).toBeTruthy();
    state.earlier = stored(hash, 'another-file');
    const s = await run();
    expect(s.report.files[0].infos).toContain("Looks like 'old-passport.jpg' on HM-1, checked 20 Nov 2026");
    expect(s.report.files[0].verdict).toBe(first.report.files[0].verdict);
    expect(JSON.stringify(s.report.files[0].failures)).toBe(JSON.stringify(first.report.files[0].failures));
  });
  it('the same bytes are said once, as seen before', async () => {
    const first = await run();
    state.earlier = stored(first.report.files[0].phash, first.report.files[0].sha256);
    const infos = (await run()).report.files[0].infos.join(' | ');
    expect(infos).not.toContain('Looks like');
  });
  it('a picture that is different is not mentioned', async () => {
    state.earlier = stored('0'.repeat(64), 'another-file');
    expect((await run()).report.files[0].infos.join(' ')).not.toContain('Looks like');
  });
});
