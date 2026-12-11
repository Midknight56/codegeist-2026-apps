/// <reference types="node" />
// A Jira admin can have a release that went out while the gate did not say CLEAR open one work item in that project.
// Nothing is stopped: Forge tells the app after the release.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

const site = vi.hoisted(() => ({ store: new Map<string, unknown>(), posts: [] as { url: string; body: any }[], admin: true, refuse: false }));
vi.mock('@forge/kvs', () => ({ kvs: {
  get: async (k: string) => structuredClone(site.store.get(k)),
  set: async (k: string, v: unknown) => { site.store.set(k, structuredClone(v)); },
  delete: async (k: string) => { site.store.delete(k); },
} }));
const answer = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 403, json: async () => body });
vi.mock('@forge/api', () => ({
  default: {
    asUser: () => ({ requestJira: async (url: unknown) => answer(String(url).includes('mypermissions') ? { permissions: { ADMINISTER: { havePermission: site.admin } } } : { displayName: 'Dana Lee' }) }),
    asApp: () => ({ requestJira: async (url: unknown, init?: { method?: string; body?: string }) => {
      if (init?.method === 'POST') { site.posts.push({ url: String(url), body: JSON.parse(init.body ?? '{}') }); return answer({ key: 'GAME-7' }, !site.refuse); }
      return answer({ issueTypes: [{ id: '3', name: 'Task', subtask: false }] });
    } }),
  },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, p, i) => a + p + (i < v.length ? String(v[i]) : ''), ''),
  privacy: { reportPersonalData: async () => [] },
  webTrigger: { getUrl: async () => '', deleteUrl: async () => {} },
}));

import * as server from '../server/index';

beforeEach(() => { site.store.clear(); site.posts.length = 0; site.admin = true; site.refuse = false; });
const call = (functionKey: string, payload: unknown = {}) =>
  (server.handler as any)({ call: { functionKey, payload }, context: { cloudId: 'local' } }, { principal: { accountId: 'acc-1' } }) as Promise<any>;
const event = (name: string) => ({ eventType: 'avi:jira:released:version', version: { id: '10', name, projectId: 10002 }, atlassianId: 'acc-9' });
const on = async () => { await call('loadSample'); await call('saveReleaseItem', { on: true }); };

describe('a work item for a release that went out while the gate did not say CLEAR', () => {
  it('is off until a Jira admin asks for it', async () => {
    await call('loadSample');
    await server.versionReleased(event('0.41'));
    expect(site.posts).toEqual([]);
    expect((await call('getState')).releaseItem).toBe(false);
  });
  it('is one work item in the project of the release, saying what the gate said and that nothing was stopped', async () => {
    await on();
    await server.versionReleased(event('0.41'));
    expect(site.posts).toHaveLength(1);
    const f = site.posts[0].body.fields;
    expect(f.project).toEqual({ id: '10002' });
    expect(f.summary).toBe('Release 0.41 went out while the gate said STOP');
    const words = JSON.stringify(f.description);
    expect(words).toContain('Lanternfall: STOP. 2 placeholders are still in this build. 7 people are missing from the credits.');
    expect(words).toContain('The release was not stopped. Made By is told after a release.');
    const s = await call('getState');
    expect(s.released[0]).toMatchObject({ version: '0.41', state: 'red', workItem: 'GAME-7' });
    expect(words + JSON.stringify(s.released)).not.toContain('acc-9');
    for (const p of s.record.people) expect(words).not.toContain(p.name);
  });
  it('is not opened a second time when the release is taken back and released again', async () => {
    await on();
    await server.versionReleased(event('0.41'));
    await server.versionReleased(event('0.41'));
    expect(site.posts).toHaveLength(1);
    expect((await call('getState')).released[0].workItem).toBe('GAME-7');
  });
  it('is not opened for a release the gate cleared', async () => {
    await on();
    const s = await call('getState');
    const rec = { ...s.record, people: s.record.people.map((p: any) => ({ ...p, listed: true })), builds: [...s.record.builds, { name: '0.50', files: [] }], assets: s.record.assets.map((a: any) => ({ ...a, placeholder: false })) };
    await call('saveRecord', { record: rec, base: rec.rev });
    await server.versionReleased(event('0.50'));
    expect((await call('getState')).released[0]).toMatchObject({ version: '0.50', state: 'green' });
    expect(site.posts).toEqual([]);
  });
  it('only a Jira admin switches it', async () => {
    await call('loadSample');
    site.admin = false;
    const r = await call('saveReleaseItem', { on: true });
    expect(r.notice).toMatch(/Only a Jira admin/);
    expect(r.releaseItem).toBe(false);
  });
  it('says so when the app may not create work items there', async () => {
    await on();
    site.refuse = true;
    await server.versionReleased(event('0.41'));
    expect((await call('getState')).released[0]).toMatchObject({ version: '0.41', problem: 'No work item: Made By may not create one in that project.' });
  });
  it('is asked for in the manifest', () => {
    expect(readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8')).toContain('- write:jira-work');
  });
});
