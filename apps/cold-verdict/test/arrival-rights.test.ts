// A file arrived on a work item. The app's own comment never reaches a customer, and the waiting list names a file only
// to a person who can see it in Jira.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const site = vi.hoisted(() => ({
  store: new Map<string, unknown>(), sent: [] as { method: string; url: string; body?: any }[],
  type: 'software' as string | undefined, jsdPublic: false as boolean | undefined, visible: true, files: ['truck.csv'] as string[],
}));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)), set: async (k: string, v: unknown) => void site.store.set(k, structuredClone(v)), delete: async (k: string) => void site.store.delete(k),
} }));
vi.mock('@forge/api', () => {
  const jira = (as: string) => async (url: unknown, init?: any) => {
    const u = String(url);
    site.sent.push({ method: init?.method ?? 'GET', url: `${as} ${u}`, ...(init?.body ? { body: JSON.parse(init.body) } : {}) });
    const answer = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body, text: async () => (u.includes('/attachment/content/') ? 'Date,Time,Temperature C\n2026-04-01,08:00:00,5\n2026-04-01,08:30:00,9\n' : '') });
    if (u.includes('?fields=project')) return answer(200, { key: 'GOODS-7', fields: { project: { key: 'GOODS', ...(site.type ? { projectTypeKey: site.type } : {}) } } });
    if (u.includes('?fields=attachment')) return site.visible ? answer(200, { fields: { attachment: site.files.map((filename) => ({ filename })) } }) : answer(404, {});
    if (u.includes('mypermissions')) return answer(200, { permissions: { ADMINISTER: { havePermission: true } } });
    if (u.endsWith('/comment')) return answer(201, { id: '900', ...(site.jsdPublic === undefined ? {} : { jsdPublic: site.jsdPublic }) });
    return answer(200, { displayName: 'Dana Lee' });
  };
  return {
    default: { asUser: () => ({ requestJira: jira('user') }), asApp: () => ({ requestJira: jira('app') }) },
    route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
    privacy: { reportPersonalData: async () => [] },
  };
});

import * as server from '../server/index';

const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;
const arrive = () => server.onAttachment({ attachment: { id: '1', issueId: '500', fileName: 'truck.csv', size: 200 } });
const writes = () => site.sent.filter((s) => s.method !== 'GET').map((s) => `${s.method} ${s.url}`);
const posted = () => site.sent.find((s) => s.method === 'POST' && s.url.endsWith('/comment'))!.body;

beforeEach(async () => {
  Object.assign(site, { type: 'software', jsdPublic: false, visible: true, files: ['truck.csv'] });
  site.store.clear();
  await call('startEmpty', { company: 'x' });
  await call('saveWatch', { projects: 'GOODS' });
  site.sent.length = 0;
});

describe('the comment that says a file arrived', () => {
  it('is an ordinary comment in a software project, as before', async () => {
    await arrive();
    expect(posted().properties).toBeUndefined();
    expect(writes()).toEqual(['POST app /rest/api/3/issue/GOODS-7/comment']);
  });
  it('is an internal note on a service project, and where the type is not known', async () => {
    for (const type of ['service_desk', 'customer_service', undefined]) {
      site.store.delete('cv:arrivals');
      site.sent.length = 0;
      site.type = type;
      await arrive();
      expect(posted().properties).toEqual([{ key: 'sd.public.comment', value: { internal: true } }]);
      expect(writes()).toHaveLength(1);
    }
  });
  it('is taken back at once when Jira does not keep it internal', async () => {
    site.type = 'service_desk';
    site.jsdPublic = true;
    await arrive();
    expect(writes()).toEqual(['POST app /rest/api/3/issue/GOODS-7/comment', 'DELETE app /rest/api/3/issue/GOODS-7/comment/900']);
  });
});

describe('the list of files waiting to be judged', () => {
  beforeEach(async () => { await arrive(); site.sent.length = 0; });
  const listed = async () => (await call('getState')).arrivals.map((a: any) => a.name);
  it('names a file to a person who can see it, asked as that person', async () => {
    expect(await listed()).toEqual(['truck.csv']);
    expect(site.sent.some((s) => s.url === 'user /rest/api/3/issue/GOODS-7?fields=attachment')).toBe(true);
  });
  it('does not name it to a person who cannot see the work item', async () => {
    site.visible = false;
    expect(await listed()).toEqual([]);
  });
  it('does not name a file kept from them on a work item they can see', async () => {
    site.files = ['other.csv'];
    expect(await listed()).toEqual([]);
  });
});
