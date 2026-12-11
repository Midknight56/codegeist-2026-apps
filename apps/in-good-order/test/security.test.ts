// The security rules of docs/BUILD.md, as tests on the real resolvers, actions and helpers. Jira and storage are replaced
// by stand-ins, so each test says what happens for a person who has, or has not, the right.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, unknown>();
vi.mock('@forge/kvs', () => ({
  kvs: {
    get: async (k: string) => mem.get(k),
    set: async (k: string, v: unknown) => void mem.set(k, v),
    delete: async (k: string) => void mem.delete(k),
  },
}));
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  return {
    ...real,
    isAdmin: vi.fn(),
    hasProjectPermission: vi.fn(),
    getIssue: vi.fn(),
    deleteIssue: vi.fn(async () => {}),
    canSeeServiceRequest: vi.fn(),
    customerFiles: vi.fn(async () => new Map([['1', 'bank.pdf']])),
    getPropertyAsApp: vi.fn(),
    getProperty: vi.fn(async () => null),
    listProjects: vi.fn(async () => []),
  };
});

import * as jira from '../src/jira';
import { handler } from '../src/resolvers';
import { proposeSlots } from '../src/actions';
import { portalView } from '../src/portal';
import { selftestAllowed, selftestProject } from '../src/selftest-auth';
import { readFileSync } from 'node:fs';

const call = (functionKey: string, payload: object = {}, accountId = 'person-1') => handler({ call: { functionKey, payload }, context: {} } as any, { principal: { accountId } } as any);
const J = jira as unknown as Record<string, ReturnType<typeof vi.fn>>;

beforeEach(() => {
  mem.clear();
  for (const k of ['isAdmin', 'hasProjectPermission', 'getIssue', 'canSeeServiceRequest', 'getPropertyAsApp']) J[k].mockReset();
  J.deleteIssue.mockClear();
});

describe('rule 3: admin calls check the caller on the server', () => {
  it('refuses a person who is not an admin on getAdmin, saveSettings and setPresentation', async () => {
    J.isAdmin.mockResolvedValue(false);
    await expect(call('getAdmin')).rejects.toThrow('Only an admin can do this');
    await expect(call('saveSettings', { settings: {} })).rejects.toThrow('Only an admin can do this');
    await expect(call('setPresentation', { on: true })).rejects.toThrow('Only an admin can do this');
    expect(mem.get('presentation')).toBeUndefined();
    expect(mem.get('settings')).toBeUndefined();
  });
  it('lets an admin read the admin data', async () => {
    J.isAdmin.mockResolvedValue(true);
    const out: any = await call('getAdmin');
    expect(out.settings.blurMinVariance).toBe(20);
  });
  it('saveSlots needs an admin of that project, or a site admin', async () => {
    J.isAdmin.mockResolvedValue(false);
    J.hasProjectPermission.mockResolvedValue(false);
    const slots = [{ name: 'Photo ID', required: true, kinds: ['image'] }];
    await expect(call('saveSlots', { projectKey: 'HM', slots })).rejects.toThrow('Only an admin of this project');
    expect(mem.get('slots:HM')).toBeUndefined();
    J.hasProjectPermission.mockResolvedValue(true);
    await call('saveSlots', { projectKey: 'HM', slots });
    expect((mem.get('slots:HM') as any[]).length).toBe(1);
    expect(J.hasProjectPermission).toHaveBeenCalledWith('HM', 'ADMINISTER_PROJECTS');
  });
  it('accepting a proposal needs an admin', async () => {
    J.isAdmin.mockResolvedValue(false);
    mem.set('proposal:HM', { slots: [], at: 'x', by: 'y' });
    J.hasProjectPermission.mockResolvedValue(false);
    await expect(call('acceptProposal', { projectKey: 'HM' })).rejects.toThrow('Only an admin of this project');
  });
  it('the propose-slots action saves a proposal for a project the person may see, and an admin must accept it', async () => {
    J.hasProjectPermission.mockResolvedValue(true);
    const out = await proposeSlots({ projectKey: 'HM', slotsJson: JSON.stringify([{ name: 'Passport', required: true, kinds: ['pdf'] }]) }, { principal: { accountId: 'p' } });
    expect(out).toMatch(/^Saved as a proposal of 1 document for HM/);
    expect(mem.get('slots:HM')).toBeUndefined(); // not in use yet
    expect((mem.get('proposal:HM') as any).slots).toHaveLength(1);
  });
  it('the propose-slots action refuses a project the person may not see', async () => {
    J.hasProjectPermission.mockResolvedValue(false);
    const out = await proposeSlots({ projectKey: 'SECRET', slotsJson: JSON.stringify([{ name: 'Passport', required: true, kinds: ['pdf'] }]) }, { principal: { accountId: 'p' } });
    expect(out).toMatch(/^Not saved\. You may not see project SECRET/);
    expect(mem.get('proposal:SECRET')).toBeUndefined();
    expect(J.hasProjectPermission).toHaveBeenCalledWith('SECRET', 'BROWSE_PROJECTS');
  });
});

describe('rule 5: "Remove the starter" removes only what the sample loader made', () => {
  it('refuses a request that only carries the sample label', async () => {
    J.getIssue.mockResolvedValue({ key: 'HM-9', labels: ['cg-sample'], attachments: [], projectKey: 'HM' });
    await expect(call('removeSample', { issueKey: 'HM-9' })).rejects.toThrow('not made by the app');
    expect(J.deleteIssue).not.toHaveBeenCalled();
  });
  it('removes a request on the loader\'s own list, and forgets it', async () => {
    mem.set('sample:keys', ['HM-10']);
    J.getIssue.mockResolvedValue({ key: 'HM-10', labels: [], attachments: [{}, {}], projectKey: 'HM' });
    J.hasProjectPermission.mockResolvedValue(true);
    const out: any = await call('removeSample', { issueKey: 'HM-10' });
    expect(out.message).toBe('Removed 1 request and 2 files. Nothing else was touched.');
    expect(J.deleteIssue).toHaveBeenCalledWith('HM-10');
    expect(mem.get('sample:keys')).toEqual([]);
    await expect(call('removeSample', { issueKey: 'HM-10' })).rejects.toThrow('not made by the app');
  });
});

describe('rule 2: as the person', () => {
  it('a call chain is the person by default, and the app only inside withApp, even when two run together', async () => {
    expect(jira.currentActor()).toBe('user');
    const inner = jira.withApp(async () => {
      await new Promise((r) => setTimeout(r, 15));
      return jira.currentActor();
    });
    await new Promise((r) => setTimeout(r, 5));
    expect(jira.currentActor()).toBe('user'); // another request in the same container is not switched
    expect(await inner).toBe('app');
    expect(jira.currentActor()).toBe('user');
  });
  it('the home page forgets a request only when Jira says it is gone, not when this person may not see it', async () => {
    mem.set('recent', ['HM-1', 'HM-2']);
    J.getIssue.mockImplementation(async (key: string) => {
      throw new jira.JiraError('x', key === 'HM-1' ? 403 : 404);
    });
    await call('home');
    expect(mem.get('recent')).toEqual(['HM-1']);
  });
  it('the customer page refuses a person who cannot see the request, and shows no internal field', async () => {
    J.canSeeServiceRequest.mockResolvedValue(false);
    await expect(portalView('HM-1')).rejects.toThrow('You cannot see this request');
    expect(J.getPropertyAsApp).not.toHaveBeenCalled();
    J.canSeeServiceRequest.mockResolvedValue(true);
    J.getPropertyAsApp.mockResolvedValue({
      testedAt: 't', ms: 5, attachmentIds: ['1'],
      report: {
        files: [{ name: 'bank.pdf', sha256: 'SECRETHASH', infos: ['Saved again 2 days after it was made'], results: [{ id: 'T9' }] }],
        slots: [{ slotId: 'b', slotName: 'Bank letter', required: true, status: 'fail', file: 'bank.pdf', reasons: ['Page 2 is blank'], failures: [{ id: 'T4', status: 'fail', reason: 'Page 2 is blank', page: 2 }] }],
        unsorted: [], notTested: 0,
      },
    });
    const v = await portalView('HM-1');
    // The advice comes from the reason the customer already reads, so it tells them nothing more.
    expect(v.slots).toEqual([{ name: 'Bank letter', required: true, status: 'fail', why: 'Page 2 is blank', todo: 'Send the file again with that page filled in or scanned.' }]);
    const text = JSON.stringify(v);
    for (const secret of ['SECRETHASH', 'Saved again', 'T4', 'T9', 'sha256', 'infos']) expect(text).not.toContain(secret);
  });
});

describe('rule 1: the self test gate', () => {
  const secret = 'a-long-random-secret-value-1234';
  it('needs the secret in a header', () => {
    expect(selftestAllowed({ 'x-selftest-key': [secret] }, secret)).toBe(true);
    expect(selftestAllowed({ 'x-selftest-key': secret }, secret)).toBe(true);
    expect(selftestAllowed({}, secret)).toBe(false);
    expect(selftestAllowed(undefined, secret)).toBe(false);
    expect(selftestAllowed({ 'x-selftest-key': ['wrong'] }, secret)).toBe(false);
    expect(selftestAllowed({ 'x-selftest-key': [secret + 'x'] }, secret)).toBe(false);
  });
  it('refuses when no secret is set, or a short one', () => {
    expect(selftestAllowed({ 'x-selftest-key': ['abc'] }, undefined)).toBe(false);
    expect(selftestAllowed({ 'x-selftest-key': ['abc'] }, 'abc')).toBe(false);
    expect(selftestAllowed({ 'x-selftest-key': [''] }, '')).toBe(false);
  });
  it('uses only the projects on the list', () => {
    expect(selftestProject(undefined, 'ITS')).toBe('ITS');
    expect(selftestProject('its', 'ITS,PLAT')).toBe('ITS');
    expect(selftestProject('HR', 'ITS')).toBeNull();
    expect(selftestProject('ITS', undefined)).toBeNull();
  });
});

describe('rule 1: the self test is not in the manifest, and compares in constant time', () => {
  it('the committed manifest holds no web trigger and no self test function', () => {
    const m = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
    expect(m).not.toMatch(/webtrigger:/);
    expect(m).not.toMatch(/selftest/i);
  });
  it('the gate uses timingSafeEqual on hashes and never reads the address', () => {
    const src = readFileSync(new URL('../src/selftest-auth.ts', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(src).toMatch(/timingSafeEqual\(/);
    expect(src).not.toMatch(/queryParameters/);
    expect(src).not.toMatch(/given\s*===\s*secret|secret\s*===\s*given/);
  });
  it('the self test file takes its key from the gate only', () => {
    const src = readFileSync(new URL('../src/selftest.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/queryParameters\?\.key/);
    expect(src).not.toMatch(/runAsApp/);
    expect(src).not.toMatch(/\.stack/);
  });
});
