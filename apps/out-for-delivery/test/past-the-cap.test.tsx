// Help, the judge guide and the write-up promise that past the monthly cap every screen and Rovo still answer and say the
// one line. Here the real server runs with the month's count used up: the work item panel, the dashboard gadget and the
// three Rovo actions that read only stored records.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { parseLink, targetKey, FAIR_USE_READS } from '@cg/engine-out-for-delivery';
import { savedCase } from '@cg/engine-out-for-delivery/fixtures';

const store = new Map<string, unknown>();
const outside: string[] = [];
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
    fetch: async (url: string) => { outside.push(url); throw new Error('no outside read in this test'); },
    privacy: {},
  };
});
vi.mock('@forge/events', () => ({ Queue: class { async push() {} } }));
vi.mock('@forge/resolver', () => ({ default: class { define() {} getDefinitions() { return {}; } } }));

const server = await import('../server/index');
const { refresh, saveRecord } = await import('../server/routes');
const { noteLinks } = await import('../server/tracking');
const { ports } = await import('../server/jira');
const { PanelBody } = await import('../static/ui/src/Panel');
const { GadgetBody } = await import('../static/ui/src/Gadget');

const saved = savedCase('gitlab-ase-mr-4378');
const link = saved.asked;
const req = { context: { accountId: 'a1', extension: { issue: { key: 'OD-1' } } } };
const who = { principal: { accountId: 'a1' } };
const month = new Date().toISOString().slice(0, 7);

beforeAll(async () => {
  const rec = await refresh(parseLink(link)!, { src: saved.source, force: true, ungated: true });
  await saveRecord(rec);
  await noteLinks({ ...ports('app'), writerMayEdit: async () => true, route: async () => ({ route: rec.route }) }, '10001', [{ text: `Blocked by ${link}`, by: ['editor'] }], 'app');
  expect(store.has(`od:route:${targetKey(parseLink(link)!)}`) || rec.route.url).toBeTruthy();
});

const spend = (used: number) => store.set(`od:meter:${month}:gbSeconds`, used);

describe('past the monthly cap', () => {
  it('the work item panel says the line on each tracked fix, with the time of the last good read', async () => {
    spend(600);
    const r: any = await (server.handlers.getItem as any)(req);
    expect(r.ok).toBe(true);
    expect(r.trackers.length).toBe(1);
    expect(r.trackers[0].view.couldNotRead).toContain(FAIR_USE_READS);
    expect(r.trackers[0].view.couldNotRead).toMatch(/Showing the last good read, from /);
    expect(r.fairUse).toBe(FAIR_USE_READS);
  });
  it('the panel says it too when nothing on the item has been read', () => {
    const html = renderToStaticMarkup(<PanelBody data={{ issueKey: 'OD-2', done: false, presentation: false, trackers: [], fairUse: FAIR_USE_READS }} busy={false} link="" setLink={() => {}} act={async () => {}} note={null} />);
    expect(html).toContain(FAIR_USE_READS);
  });
  it('the dashboard gadget says the line and the time', async () => {
    spend(600);
    const r: any = await (server.handlers.getArrived as any)(req);
    expect(r.fairUse).toContain(FAIR_USE_READS);
    expect(r.fairUse).toMatch(/Showing the last good read, from /);
    expect(renderToStaticMarkup(<GadgetBody data={r} />)).toContain(FAIR_USE_READS);
  });
  it('tracking_for_work_item, fixes_ready and wait_or_work_around say the line', async () => {
    spend(600);
    for (const answer of [
      await server.itemAction({ issueKey: 'OD-1' }, who),
      await server.readyAction({}, who),
      await server.waitAction({ link }, who),
      await server.whereAction({ link }, who),
    ]) expect(answer).toContain(FAIR_USE_READS);
  });
  it('and none of this reads outside', () => {
    expect(outside).toEqual([]);
  });
});

describe('under the cap nothing says it', () => {
  it('panel, gadget and Rovo are as before', async () => {
    spend(1);
    const p: any = await (server.handlers.getItem as any)(req);
    const g: any = await (server.handlers.getArrived as any)(req);
    expect(p.fairUse).toBeNull();
    expect(g.fairUse).toBeNull();
    for (const answer of [await server.itemAction({ issueKey: 'OD-1' }, who), await server.readyAction({}, who), await server.waitAction({ link }, who)]) expect(answer).not.toContain(FAIR_USE_READS);
    expect(JSON.stringify([p, g])).not.toContain(FAIR_USE_READS);
  });
});
