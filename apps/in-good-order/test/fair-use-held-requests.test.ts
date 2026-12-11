// Past the monthly use a request whose saved result fails stays held. Only a request with no current result is let through.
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
    const p = path.match(/\/issue\/([A-Z]+-\d+|\d+)\/properties\/(.+)$/);
    if (p) {
      if (method === 'PUT') { state.props.set(p[2], JSON.parse(init.body)); return answer(200, {}); }
      if (method === 'DELETE') { state.props.delete(p[2]); return answer(204, {}); }
      return state.props.has(p[2]) ? answer(200, { value: state.props.get(p[2]) }) : answer(404, {});
    }
    if (/\/issue\/([A-Z]+-\d+|\d+)\?fields=/.test(path)) return answer(200, { key: 'HM-2', id: '1', fields: { summary: 'Open an account', project: { key: 'HM' }, labels: [], created: '2026-12-01T00:00:00Z', reporter: { accountId: 'cust-1' }, attachment: state.names.map((n, i) => ({ id: String(i + 1), filename: n, size: 100, mimeType: 'x', created: `2026-12-0${i + 1}T00:00:00Z` })) } });
    const c = path.match(/\/attachment\/content\/(\d+)$/);
    if (c) return answer(200, {}, files.find((f) => f.name === state.names[Number(c[1]) - 1])!.bytes);
    if (path.endsWith('/search/jql')) return answer(200, { issues: String(init.body).includes('statusCategory') ? state.open : [] });
    if (path.includes('/mypermissions')) return answer(200, { permissions: { ADMINISTER: { havePermission: true }, ADMINISTER_PROJECTS: { havePermission: true }, BROWSE_PROJECTS: { havePermission: true } } });
    if (/\/rest\/servicedeskapi\/request\/[A-Z]+-\d+$/.test(path)) return answer(path.endsWith('HM-2') ? 200 : 404, {});
    if (method === 'POST' && /\/comment$/.test(path)) return answer(201, {});
    return answer(404, {});
  };
  const client = { requestJira, requestTeamworkGraph: async () => answer(200, { data: {} }) };
  return { ...real, default: { asUser: () => client, asApp: () => client } };
});

import { handler } from '../src/resolvers';
import { onAttachment, onDeleted, runOnArrival } from '../src/events';
import { pictureKey } from '../static/ui/src/pages';
import { FAIR_USE_FULL, PAUSED_PROP } from '../src/fair-use';

vi.mock('@forge/events', () => ({ Queue: class { push = async () => ({ jobId: 'j' }); } }));

const month = new Date().toISOString().slice(0, 7);
const spend = () => mem.set(`meter:${month}:gbSeconds`, 500);
const context = { extension: { issue: { key: 'HM-2' } } };
const call = (functionKey: string, payload: object = {}) =>
  handler({ call: { functionKey, payload }, context } as any, { principal: { accountId: 'agent-1' } } as any) as Promise<any>;
const marked = () => state.props.has(PAUSED_PROP);
/** The workflow rule of the manifest, on the properties the request carries. */
const mayMove = () => state.props.has('cg.iggo.complete') || String((state.props.get(PAUSED_PROP) as any)?.until ?? '') > new Date().toISOString();
const newFile = () => state.names.push('id-front.jpg');
const writes = () => calls.filter((c) => c.method !== 'GET' && !c.path.endsWith('/search/jql'));

/** A request that was checked and does not pass: documents are missing. */
async function checkedAndFailing() {
  const s = await call('testNow');
  expect(s.stale).toBe(false);
  expect(s.lock.ok).toBe(false);
  spend();
  calls.length = 0;
}

beforeEach(() => {
  mem.clear();
  calls.length = 0;
  state.names = ['bank-letter.pdf', 'id-front.jpg'];
  state.props = new Map();
  state.open = [];
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('past the monthly use, the Documents panel', () => {
  it('shows the saved result from the app\'s own storage and asks Jira nothing', async () => {
    await checkedAndFailing();
    const s = await call('getState');
    expect(s.report.files.length).toBe(2);
    expect(s.fairUse.ok).toBe(false);
    expect(s.saved).toBe(true);
    expect(calls).toEqual([]);
    expect(mayMove()).toBe(false);
  });
  it('asks the server for no file picture from a saved result, so one open is one call', async () => {
    await checkedAndFailing();
    expect(pictureKey(await call('getState'))).toBe('');
    expect(pictureKey({ attachments: [{ id: '5' }, { id: '6' }] })).toBe('5,6');
    expect(pictureKey(null)).toBe('');
    expect(pictureKey(await call('markComplete', { overrideReason: 'Checked by hand at the counter' }))).toBe('');
  });
  it('shows a saved result as it is when files changed: the file event is what lets that request move', async () => {
    await checkedAndFailing();
    newFile();
    await call('getState');
    expect(calls).toEqual([]);
    expect(mayMove()).toBe(false);
    await onAttachment({ attachment: { issueId: '1' } });
    expect(mayMove()).toBe(true);
  });
  it('lets a request with no saved result move, with one write the first time and none after', async () => {
    spend();
    await expect(call('getState')).rejects.toThrow(FAIR_USE_FULL);
    expect(calls.map((c) => c.method)).toEqual(['PUT']);
    expect(mayMove()).toBe(true);
    calls.length = 0;
    await expect(call('getState')).rejects.toThrow(FAIR_USE_FULL);
    expect(calls).toEqual([]);
  });
  it('no other call marks a request', async () => {
    spend();
    for (const name of ['testNow', 'moveFile', 'thumbnails', 'sendMessage', 'portalPlace']) await expect(call(name), name).rejects.toThrow(FAIR_USE_FULL);
    expect(marked()).toBe(false);
  });
  it('still lets a person finish: not without a reason, and with one', async () => {
    await checkedAndFailing();
    await expect(call('markComplete')).rejects.toThrow(/do not pass|does not pass/);
    expect(mayMove()).toBe(false);
    await call('markComplete', { overrideReason: 'Checked by hand at the counter' });
    expect(mayMove()).toBe(true);
    expect(marked()).toBe(false);
    calls.length = 0;
    expect((await call('getState')).completed?.overridden).toBe(true);
    expect(calls).toEqual([]);
  });
});

describe('past the monthly use, the customer page', () => {
  const ONLY_NOTE = { tested: false, allIn: false, slots: [], message: null, seenBefore: [], note: FAIR_USE_FULL };
  it('answers with the note alone: no document names, no reasons, and Jira is asked nothing', async () => {
    await checkedAndFailing();
    const names = (await call('getState')).slots.map((x: any) => x.name);
    expect(names.length).toBeGreaterThan(0);
    calls.length = 0;
    const v = await call('portal');
    expect(v).toEqual(ONLY_NOTE);
    for (const n of [...names, 'bank-letter']) expect(JSON.stringify(v)).not.toContain(n);
    expect(calls).toEqual([]);
    expect(mayMove()).toBe(false);
  });
  it('answers the same for a request with no saved result, and lets that one move', async () => {
    spend();
    expect(await call('portal')).toEqual(ONLY_NOTE);
    expect(calls.map((c) => c.method)).toEqual(['PUT']);
    expect(mayMove()).toBe(true);
  });
});

describe('the saved copy', () => {
  it('holds no account ID, also after an override', async () => {
    await checkedAndFailing();
    await call('markComplete', { overrideReason: 'Checked by hand at the counter' });
    const kept = JSON.stringify(mem.get('copy:HM-2'));
    expect(kept).toContain('bank-letter');
    for (const id of ['cust-1', 'agent-1', 'accountId']) expect(kept).not.toContain(id);
  });
});

describe('past the monthly use, a file event', () => {
  it('marks nothing while the saved result is current', async () => {
    await checkedAndFailing();
    await onAttachment({ attachment: { issueId: '1' } });
    await runOnArrival({ body: { issueId: '1', token: 't' } });
    expect(mayMove()).toBe(false);
  });
  it('lets the request move when a new file cannot be checked', async () => {
    await checkedAndFailing();
    newFile();
    await onAttachment({ attachment: { issueId: '1' } });
    expect(mayMove()).toBe(true);
  });
});

describe('a new check', () => {
  it('takes an old mark away, so a failing request is held again', async () => {
    state.props.set(PAUSED_PROP, { until: '2099-01-01T00:00:00.000Z' });
    await call('testNow');
    expect(marked()).toBe(false);
    expect(mayMove()).toBe(false);
  });
});

describe('a deleted request', () => {
  it('takes its saved copy with it, also past the monthly use', async () => {
    await checkedAndFailing();
    expect(mem.has('copy:HM-2')).toBe(true);
    await onDeleted({ issue: { id: '1', key: 'HM-2' } });
    expect(mem.has('copy:HM-2')).toBe(false);
    expect(calls).toEqual([]);
  });
});

describe('a deleted work item with no saved result', () => {
  it('costs the site nothing: it is not counted and nothing is written', async () => {
    const before = JSON.stringify([...mem]);
    await onDeleted({ issue: { id: '9', key: 'OTHER-9' } });
    expect(JSON.stringify([...mem])).toBe(before);
    expect(calls).toEqual([]);
  });
});
