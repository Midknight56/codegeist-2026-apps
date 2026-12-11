// Presentation view names no outside product, and the install line is one: the dashboard gadget showed
// "pip install pydantic==2.14.2" with the view on. With it on, the line says only the version.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { parseLink } from '@cg/engine-out-for-delivery';
import { savedCase } from '@cg/engine-out-for-delivery/fixtures';

const store = new Map<string, unknown>();
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => store.get(k),
  set: async (k: string, v: unknown, o?: any) => { const old = store.get(k); store.set(k, v); return o?.returnValue === 'PREVIOUS' ? { value: old } : undefined; },
  delete: async (k: string) => { store.delete(k); },
} }));
const item = { id: '10001', key: 'OD-1', fields: { summary: 'Waiting on the fix', status: { statusCategory: { key: 'new' } }, project: { key: 'OD' }, assignee: null } };
vi.mock('@forge/api', () => {
  const answer = (body: unknown) => ({ ok: true, status: 200, text: async () => JSON.stringify(body), json: async () => body });
  const jira = async (path: string) => {
    if (path.includes('/search/jql')) return answer({ issues: [item] });
    if (path.includes('/mypermissions')) return answer({ permissions: { ADMINISTER: { havePermission: false } } });
    if (path.includes('/rest/api/3/field')) return answer([]);
    return answer(item);
  };
  const who = { requestJira: jira };
  return {
    default: { asUser: () => who, asApp: () => who },
    route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, x, i) => a + x + (v[i] ?? ''), ''),
    fetch: async () => { throw new Error('no outside read in this test'); },
    privacy: {},
  };
});
vi.mock('@forge/events', () => ({ Queue: class { async push() {} } }));
vi.mock('@forge/resolver', () => ({ default: class { define() {} getDefinitions() { return {}; } } }));

const server = await import('../server/index');
const { refresh, saveRecord } = await import('../server/routes');
const { noteLinks } = await import('../server/tracking');
const { ports } = await import('../server/jira');
const { GadgetBody } = await import('../static/ui/src/Gadget');

const saved = savedCase('pydantic-13993');
const req = { context: { accountId: 'a1' } };
const call = (name: string, payload?: unknown): Promise<any> => (server.handlers as any)[name]({ ...req, payload });
const rows = (r: any) => [...r.week, ...r.earlier];

beforeAll(async () => {
  const rec = await refresh(parseLink(saved.asked)!, { src: saved.source, force: true, ungated: true });
  await saveRecord(rec);
  await noteLinks({ ...ports('app'), writerMayEdit: async () => true, route: async () => ({ route: rec.route }) }, '10001', [{ text: `Blocked by ${saved.asked}`, by: ['editor'] }], 'app');
});

describe('the install line on the dashboard gadget', () => {
  it('names the installer and the package with Presentation view off', async () => {
    const r = await call('getArrived');
    expect(rows(r).map((x: any) => x.install)).toEqual(['pip install pydantic==2.14.2']);
  });
  it('says only the version with Presentation view on', async () => {
    await call('setPresentation', { on: true });
    const r = await call('getArrived');
    expect(rows(r).map((x: any) => x.install)).toEqual(['install version 2.14.2']);
    const shown = renderToStaticMarkup(<GadgetBody data={r} />);
    expect(shown).toContain('install version 2.14.2');
    expect(shown).not.toMatch(/pydantic|pip install/i);
    await call('setPresentation', { on: false });
  });
  it('is the same in the local stand in the film is shot on', async () => {
    vi.stubGlobal('location', { search: '?presentation&gadget' });
    const { mockCall } = await import('../static/ui/src/mock');
    const r: any = await mockCall('getArrived');
    const lines = rows(r).map((x: any) => x.install).filter(Boolean);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line).toMatch(/^install version [0-9][\w.]*$/);
    vi.unstubAllGlobals();
  });
});
