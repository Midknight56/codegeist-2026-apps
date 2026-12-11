// A file is read once, a changed list or limit dates the old result, and a saved rewording lasts while it is true.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { harlowFiles } from '../../../packages/engines/in-good-order/fixtures/sample';

const { mem, calls, state } = vi.hoisted(() => ({
  mem: new Map<string, unknown>(),
  calls: [] as { method: string; path: string }[],
  state: { names: [] as string[], props: new Map<string, unknown>(), open: [] as any[] },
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
    if (c) return answer(200, {}, files.find((f) => f.name === state.names[Number(c[1]) - 1])!.bytes);
    if (path.endsWith('/search/jql')) return answer(200, { issues: String(init.body).includes('statusCategory') ? state.open : [] });
    if (path.includes('/mypermissions')) return answer(200, { permissions: { ADMINISTER: { havePermission: true }, ADMINISTER_PROJECTS: { havePermission: true }, BROWSE_PROJECTS: { havePermission: true } } });
    if (/\/rest\/servicedeskapi\/request\/[A-Z]+-\d+$/.test(path)) return answer(path.endsWith('HM-2') ? 200 : 404, {});
    return answer(404, {});
  };
  const client = { requestJira, requestTeamworkGraph: async () => answer(200, { data: {} }) };
  return { ...real, default: { asUser: () => client, asApp: () => client } };
});

import { handler } from '../src/resolvers';
import { saveCustomerMessage } from '../src/actions';
import { buildMessage } from '@cg/engine-in-good-order';
import { portalView, queueRows } from '../src/portal';
import { meter } from '../src/store';

const call = (functionKey: string, payload: object = {}) =>
  handler({ call: { functionKey, payload }, context: { extension: { issue: { key: 'HM-2' } } } } as any, { principal: { accountId: 'agent-1' } } as any) as Promise<any>;
const file = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const doc = (f: string) => readFileSync(new URL(`../../../docs/submission/in-good-order/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const downloads = () => calls.filter((c) => c.path.includes('/attachment/content/')).length;
const slot = (id: string, words: string[], more: object = {}) => ({ id, name: id, required: true, kinds: ['pdf', 'image'], keywords: words, ...more });

beforeEach(() => {
  mem.clear();
  calls.length = 0;
  state.names = ['bank-letter.pdf', 'id-front.jpg'];
  state.props = new Map();
  state.open = [];
});

describe('a file is read and checked once', () => {
  it('moving it reads nothing again and charges nothing', async () => {
    const first = await call('testNow');
    expect(downloads()).toBe(2);
    const used = (await meter.check()).usedRuns;
    calls.length = 0;
    const moved = await call('moveFile', { fileName: 'bank-letter.pdf', slotId: 'signed-form' });
    expect(downloads()).toBe(0);
    expect((await meter.check()).usedRuns).toBe(used);
    expect(moved.report.slots.find((s: any) => s.slotId === 'signed-form').file).toBe('bank-letter.pdf');
    expect(moved.report.files.find((f: any) => f.name === 'id-front.jpg').results).toEqual(first.report.files.find((f: any) => f.name === 'id-front.jpg').results);
  });
  it('a new file is the only one read', async () => {
    await call('testNow');
    calls.length = 0;
    state.names = [...state.names, 'contract.pdf'];
    const s = await call('testNow');
    expect(downloads()).toBe(1);
    expect(s.report.files.map((f: any) => f.name)).toEqual(['bank-letter.pdf', 'id-front.jpg', 'contract.pdf']);
  });
  it('a changed limit reads them again', async () => {
    await call('testNow');
    calls.length = 0;
    mem.set('settings', { blurMinVariance: 1 });
    await call('testNow');
    expect(downloads()).toBe(2);
  });
});

describe('a changed list or limit makes the old result out of date', () => {
  it('says so until the files are checked again', async () => {
    await call('testNow');
    expect((await call('getState')).stale).toBe(false);
    mem.set('slots:HM', [slot('Passport', ['passport'])]);
    expect((await call('getState')).stale).toBe(true);
    expect((await call('testNow')).stale).toBe(false);
  });
});

describe('a saved rewording lasts as long as what it says is true', () => {
  const save = async () => {
    const s = await call('testNow');
    const warm = buildMessage(s.report)!.replace('Hello,', 'Hello there,');
    expect(await saveCustomerMessage({ issueKey: 'HM-2', text: warm }, { principal: { accountId: 'agent-1' } })).toMatch(/^Saved/);
    return warm;
  };
  it('"Check now" on the same files keeps it', async () => {
    const warm = await save();
    await new Promise((r) => setTimeout(r, 5));
    expect((await call('testNow')).reworded?.text).toBe(warm);
  });
  it('new results drop it', async () => {
    await save();
    state.names = [...state.names, 'contract.pdf'];
    expect((await call('testNow')).reworded).toBeNull();
  });
  it('the panel reads again when you come back to it, and has a button for it', () => {
    expect(file('static/ui/src/Panel.tsx')).toContain("addEventListener('focus'");
    expect(file('static/ui/src/Panel.tsx')).toContain('>Refresh</button>');
  });
});

describe('the settings show what a proposed list asks for, and can go back', () => {
  it('the banner names kinds, pages, words and what is optional', () => {
    expect(file('static/ui/src/Admin.tsx')).toContain('slotSentence');
  });
  it("a project's own list can be taken away", async () => {
    mem.set('slots:HM', [slot('Passport', ['passport'])]);
    expect(await call('saveSlots', { projectKey: 'HM', slots: [] })).toEqual({ slots: [] });
    expect(mem.has('slots:HM')).toBe(false);
    expect(file('static/ui/src/Admin.tsx')).toContain('Back to the default list');
  });
});

describe('the customer still hears of an optional document that failed', () => {
  const put = (optional: 'fail' | 'pass') => state.props.set('cg.iggo.report', { testedAt: '2026-12-04T00:00:00Z', attachmentIds: ['1'], report: { files: [], unsorted: [], notTested: 0, slots: [
    { slotId: 'a', slotName: 'Photo ID', required: true, status: 'pass', file: 'a.jpg', reasons: [], failures: [] },
    { slotId: 'b', slotName: 'Bank letter', required: false, status: optional, file: 'b.pdf', reasons: optional === 'fail' ? ['Page 2 is blank'] : [], failures: optional === 'fail' ? [{ id: 'T4', status: 'fail', reason: 'Page 2 is blank', page: 2 }] : [] },
  ] } });
  it('with everything needed in', async () => {
    put('fail');
    const v = await portalView('HM-2');
    expect([v.allIn, v.optionalFailed]).toEqual([true, true]);
    expect(file('static/ui/src/Portal.tsx')).toContain('v.optionalFailed');
  });
  it('and says nothing more when nothing failed', async () => {
    put('pass');
    expect((await portalView('HM-2')).optionalFailed).toBe(false);
  });
});

describe('the queue holds a request that has no file yet', () => {
  const none = { key: 'HM-9', fields: { summary: 'New account', created: '2026-12-01T00:00:00Z', attachment: [] }, properties: {} };
  it('where the project has its own list of documents', async () => {
    mem.set('slots:HM', [slot('Passport', ['passport']), slot('Lease', ['lease'], { required: false })]);
    state.open = [none];
    expect((await queueRows('HM')).map((r) => [r.key, r.line, r.missing])).toEqual([['HM-9', 'No files yet. 1 document is needed.', 1]]);
  });
  it('not in a project nobody set a list for', async () => {
    state.open = [none];
    expect(await queueRows('HM')).toEqual([]);
  });
});

describe('teams that cannot be read are not shouted on the work item', () => {
  it('the panel shows the line only when it has nobody to hand to', () => {
    expect(file('static/ui/src/Panel.tsx')).toContain('state.couldNotRead && !state.handTo');
  });
  it('a team is not said to be led by a person who is only in it', () => {
    expect(file('src/graph.ts')).not.toContain('led by');
  });
});

describe('the words match the checks', () => {
  it('a file that opens with no password passes', () => {
    expect(doc('devpost.md')).not.toContain('A password request or an Encrypt entry in the file fails it');
    expect(doc('devpost.md')).toContain('opens with no password passes');
  });
  it('no comma where a full stop belongs', () => expect(doc('devpost.md')).not.toContain('of that customer, The same'));
});

describe('nothing on the request says "sample" to someone looking at it', () => {
  it('not inside the drawn ID card', () => {
    expect(file('../../packages/engines/in-good-order/fixtures/sample.ts')).not.toMatch(/'[^'\n]*SAMPLE[^'\n]*'/);
  });
  it('nor as a label the app puts on it: its own note says which request it made', () => {
    expect(file('src/jira.ts')).not.toContain("'cg-sample'");
    expect(file('src/resolvers.ts')).toContain('(await sampleKeys()).includes(key)');
  });
});
