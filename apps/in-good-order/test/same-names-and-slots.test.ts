// Two files with one name, what failed for a slot, and a reworded message that keeps each reason with its file.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { harlowFiles } from '../../../packages/engines/in-good-order/fixtures/sample';

const { mem, calls, state } = vi.hoisted(() => ({
  mem: new Map<string, unknown>(),
  calls: [] as { method: string; path: string }[],
  state: { names: [] as string[], props: new Map<string, unknown>(), site: true },
}));
vi.mock('@forge/kvs', () => ({ kvs: { get: async (k: string) => mem.get(k), set: async (k: string, v: unknown) => void mem.set(k, v), delete: async (k: string) => void mem.delete(k) } }));
vi.mock('../src/graph', () => ({ handTo: async () => ({ handTo: null, couldNotRead: null }) }));
vi.mock('@forge/api', async (orig) => {
  const real: any = await orig();
  const files = harlowFiles();
  const answer = (status: number, body: unknown, bytes?: Uint8Array) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => (bytes ?? new Uint8Array([1])).slice().buffer, headers: { get: () => 'image/png' } });
  const requestJira = async (r: any, init: any = {}) => {
    const path = String(r.value_ ?? r.value ?? r);
    const method = init.method ?? 'GET';
    calls.push({ method, path });
    if (/\/rest\/servicedeskapi\/request\/[^/]+\/comment$/.test(path)) return answer(201, {});
    if (/\/rest\/servicedeskapi\/request\/[A-Z]+-\d+$/.test(path)) return answer(404, {});
    const p = path.match(/\/issue\/([A-Z]+-\d+)\/properties\/(.+)$/);
    if (p) {
      if (method === 'PUT') { state.props.set(p[2], JSON.parse(init.body)); return answer(200, {}); }
      if (method === 'DELETE') { state.props.delete(p[2]); return answer(204, {}); }
      return state.props.has(p[2]) ? answer(200, { value: state.props.get(p[2]) }) : answer(404, {});
    }
    if (/\/issue\/[A-Z]+-\d+\?fields=/.test(path)) return answer(200, { key: 'HM-2', id: '1', fields: { summary: 'Open an account', project: { key: 'HM' }, labels: [], created: '2026-12-01T00:00:00Z', reporter: { accountId: 'cust-1' }, attachment: state.names.map((n, i) => ({ id: String(i + 1), filename: n, size: 100, mimeType: 'x', created: `2026-12-0${i + 1}T00:00:00Z` })) } });
    const c = path.match(/\/attachment\/content\/(\d+)$/);
    if (c) return answer(200, {}, files.find((f) => f.name === 'bank-letter.pdf')!.bytes);
    if (path.includes('/attachment/thumbnail/')) return answer(200, {});
    if (/\/rest\/api\/3\/attachment\/\d+$/.test(path)) return answer(200, { filename: 'bank-letter.pdf', size: 100 });
    if (path.includes('/mypermissions')) {
      const project = path.includes('projectKey=');
      return answer(200, { permissions: { ADMINISTER: { havePermission: state.site }, ADMINISTER_PROJECTS: { havePermission: project }, BROWSE_PROJECTS: { havePermission: true } } });
    }
    return answer(404, {});
  };
  const client = { requestJira, requestTeamworkGraph: async () => answer(200, { data: {} }) };
  return { ...real, default: { asUser: () => client, asApp: () => client } };
});

import { checkReword, type RequestReport } from '@cg/engine-in-good-order';
import { handler } from '../src/resolvers';
import { testAttachment } from '../src/actions';
import { displayNames } from '../src/service';

const call = (functionKey: string, payload: object = {}, extension: object = { issue: { key: 'HM-2' } }) =>
  handler({ call: { functionKey, payload }, context: { extension } } as any, { principal: { accountId: 'agent-1' } } as any) as Promise<any>;
const file = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const att = (id: string, fileName: string, created: string) => ({ id, fileName, size: 1, mimeType: 'x', created });

beforeEach(() => { mem.clear(); calls.length = 0; state.names = ['bank-letter.pdf', 'bank-letter.pdf']; state.props = new Map(); state.site = true; });

describe('two files with one name stay two files', () => {
  it('the later one is numbered, before its ending', () => {
    const out = displayNames([att('2', 'image.jpg', '2026-12-02'), att('1', 'image.jpg', '2026-12-01'), att('3', 'a', '2026-12-03'), att('4', 'a', '2026-12-04')]);
    expect(out.map((a) => [a.id, a.fileName])).toEqual([['2', 'image (2).jpg'], ['1', 'image.jpg'], ['3', 'a'], ['4', 'a (2)']]);
  });
  it('in the checks, the panel list and the small pictures', async () => {
    const s = await call('testNow');
    expect(s.report.files.map((f: any) => f.name)).toEqual(['bank-letter.pdf', 'bank-letter (2).pdf']);
    expect(s.attachments.map((a: any) => a.fileName)).toEqual(['bank-letter.pdf', 'bank-letter (2).pdf']);
  });
  it('the slot takes the newest of them', async () => {
    const s = await call('testNow');
    expect(s.report.slots.find((x: any) => x.file)?.file ?? s.report.unsorted.at(-1)).toBe('bank-letter (2).pdf');
  });
});

describe('what failed for the slot shows on the file too', () => {
  it('too few pages is not a row of green marks', async () => {
    state.names = ['bank-letter.pdf'];
    mem.set('slots:HM', [{ id: 'bank', name: 'Bank letter', required: true, kinds: ['pdf'], keywords: ['bank'], minPages: 5 }]);
    const s = await call('testNow');
    const f = s.report.files[0];
    expect(f.results.filter((r: any) => r.id === 'T3').map((r: any) => r.status)).toEqual(['fail']);
    expect(f.verdict).toBe('fail');
    expect(f.failures.map((r: any) => r.id)).toContain('T3');
  });
});

describe('a reworded message keeps each page and reason with its own file', () => {
  const row = (file: string, reason: string, id: string, page?: number) => ({ slotId: file, slotName: file, required: true, status: 'fail', file, reasons: [reason], failures: [{ id, status: 'fail', reason, ...(page ? { page } : {}) }] });
  const report = { slots: [row('a.pdf', 'Page 2 is blank', 'T4', 2), row('b.pdf', 'Page 3 is blank', 'T4', 3)], files: [], unsorted: [], notTested: 0 } as unknown as RequestReport;
  it('swapped pages are refused', () => {
    const r = checkReword('a.pdf: page 3 is blank. b.pdf: page 2 is blank.', report);
    expect(r.ok).toBe(false);
    expect((r as any).reasons.join(' ')).toContain("page 2 of 'a.pdf'");
  });
  it('a sentence after the file\'s own still belongs to it', () => expect(checkReword('Please send a.pdf again. Page 2 is blank. Please send b.pdf too. Its page 3 is blank.', report)).toEqual({ ok: true }));
  it('two files in one sentence with the pages muddled are refused', () => expect(checkReword('a.pdf with b.pdf have blank pages 2 3.', report).ok).toBe(false));
});

describe('the agent\'s single file check counts too', () => {
  it('is charged to the month', async () => {
    await testAttachment({ attachmentId: '1' });
    expect([...mem.entries()].filter(([k]) => /runs/.test(k)).map(([, v]) => v)).toEqual([1]);
  });
});

describe('small pictures', () => {
  it('are asked for photos only', async () => {
    state.names = ['id.jpg', 'letter.pdf'];
    await call('thumbnails');
    expect(calls.filter((c) => c.path.includes('/thumbnail/')).map((c) => c.path.match(/thumbnail\/(\d+)/)![1])).toEqual(['1']);
  });
});

describe('a sent message is remembered', () => {
  it('after a reload', async () => {
    state.names = ['bank-letter.pdf'];
    await call('testNow');
    await call('sendMessage', { text: 'Please send these again' });
    expect((await call('getState')).sentAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(file('static/ui/src/Panel.tsx')).toContain('state.sentAt');
  });
});

describe('a project admin can set their own project\'s list', () => {
  beforeEach(() => { state.site = false; });
  it('opens the settings for that project only, without the site wide limits', async () => {
    const d = await call('getAdmin', { projectKey: 'HM' }, { type: 'jira:projectSettingsPage', project: { key: 'HM' } });
    expect(d.siteAdmin).toBe(false);
    expect(d.projects).toEqual([{ key: 'HM', name: 'HM' }]);
    await expect(call('saveSettings', { settings: d.settings })).rejects.toThrow();
  });
  it('is a page in the project\'s settings', () => {
    expect(file('manifest.yml')).toContain('jira:projectSettingsPage:');
    expect(file('static/ui/src/main.tsx')).toContain('jira:projectSettingsPage');
  });
});

describe('the screens', () => {
  const admin = () => file('static/ui/src/Admin.tsx');
  const detail = () => file('static/ui/src/FileDetail.tsx');
  it('let commas be typed in the words box', () => {
    expect(admin()).toContain('value={typed[i] ?? s.keywords.join');
  });
  it('show the measured scores and open the file', () => {
    expect(detail()).toContain('scoreOf(');
    expect(detail()).toContain('Open the file');
  });
  it('keep the teams line out of the way of the documents', () => {
    const panel = file('static/ui/src/Panel.tsx');
    expect(panel.indexOf('data-testid="cnr"')).toBeGreaterThan(panel.indexOf('data-testid="slots"'));
  });
  it('open the assistant on the message', () => expect(file('static/ui/src/Panel.tsx')).toContain("rovo.open({ type: 'forge', agentKey: 'iggo-agent'"));
});

describe('the write up', () => {
  it('says what the one blank page miss was', () => expect(readFileSync(new URL('../../../docs/submission/in-good-order/devpost.md', import.meta.url), 'utf8')).toContain('background colour'));
});
