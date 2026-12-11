// An empty site (BUILD.md): no project fits, so the app makes its own service desk project from Jira's own template,
// records it in the sample ledger, and "Remove the starter" removes it (and only it). Written first.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, unknown>();
vi.mock('@forge/kvs', () => ({ kvs: { get: async (k: string) => mem.get(k), set: async (k: string, v: unknown) => void mem.set(k, v), delete: async (k: string) => void mem.delete(k) } }));
vi.mock('../src/graph', () => ({ handTo: async () => ({ handTo: null, couldNotRead: null }) }));
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  return {
    ...real,
    isAdmin: vi.fn(), isSiteAdmin: vi.fn(), hasServiceDesk: vi.fn(), listProjects: vi.fn(async () => []), hasProjectPermission: vi.fn(),
    projectKeyFree: vi.fn(), createProject: vi.fn(), projectDescription: vi.fn(), deleteProject: vi.fn(), projectHasOtherRequests: vi.fn(),
    createRequestIssue: vi.fn(), setProperty: vi.fn(async () => {}), attachFile: vi.fn(async () => {}), getIssue: vi.fn(), deleteIssue: vi.fn(async () => {}), giveProjectAdmin: vi.fn(async () => {}),
  };
});
const loadSample = vi.fn(async (k: string) => ({ issueKey: `${k}-1` }));
vi.mock('../src/service', async (orig) => {
  const real = await orig<typeof import('../src/service')>();
  return { ...real, loadSample: (...a: unknown[]) => (loadSample as any)(...a) };
});

import * as jira from '../src/jira';
import { handler } from '../src/resolvers';
import { SAMPLE_PROJECT_MARK, SERVICE_TEMPLATE } from '../src/service';
import { copy } from '../static/ui/src/copy';

const J = jira as unknown as Record<string, ReturnType<typeof vi.fn>>;
const call = (functionKey: string, payload: object = {}) => handler({ call: { functionKey, payload }, context: {} } as any, { principal: { accountId: 'p1' } } as any);

beforeEach(() => {
  mem.clear();
  for (const f of [J.isSiteAdmin, J.hasServiceDesk, J.isAdmin, J.hasProjectPermission, J.projectKeyFree, J.createProject, J.projectDescription, J.deleteProject, J.createRequestIssue, J.getIssue, J.deleteIssue, loadSample]) f.mockClear();
  J.isAdmin.mockResolvedValue(true);
  J.isSiteAdmin.mockResolvedValue(true);
  J.hasServiceDesk.mockResolvedValue(false);
  J.projectKeyFree.mockResolvedValue(true);
  J.projectHasOtherRequests.mockReset();
  J.projectHasOtherRequests.mockResolvedValue(false);
  J.createProject.mockReset();
  J.createProject.mockResolvedValue({ key: 'IGO', id: '10000' });
  J.createRequestIssue.mockResolvedValue({ key: 'IGO-1', id: '1', requestType: 'Ask a question' });
  J.getIssue.mockResolvedValue({ key: 'IGO-1', attachments: [1, 2, 3, 4, 5, 6], labels: ['cg-sample'], projectKey: 'IGO' });
});

describe('Create a starter project', () => {
  it('uses Jira\'s own service desk template, a key named after the app, and a mark in the description', async () => {
    await call('createSampleProject');
    const body = J.createProject.mock.calls[0][0];
    expect(body).toMatchObject({ key: 'IGO', projectTypeKey: 'service_desk', projectTemplateKey: 'com.atlassian.servicedesk:company-managed-general-service-project' });
    expect(SERVICE_TEMPLATE).toBe('com.atlassian.servicedesk:company-managed-general-service-project');
    expect(body.name).toBe('Harlow Mutual desk'); // no word that says the data is made up
    expect(body.description).toContain(SAMPLE_PROJECT_MARK);
  });
  it('is for a site admin only, checked on the server', async () => {
    J.isSiteAdmin.mockResolvedValue(false);
    await expect(call('createSampleProject')).rejects.toThrow('Only a site admin can make a new project here');
    expect(J.createProject).not.toHaveBeenCalled();
  });
  it('takes the next free key when IGO is used', async () => {
    J.projectKeyFree.mockImplementation(async (k: string) => k !== 'IGO' && k !== 'IGO2');
    J.createProject.mockResolvedValue({ key: 'IGO3', id: '3' });
    await call('createSampleProject');
    expect(J.createProject.mock.calls[0][0].key).toBe('IGO3');
    expect(J.createProject.mock.calls[0][0].name).toBe('Harlow Mutual desk 3');
  });
  it('tries the next name when a project already has that name', async () => {
    J.createProject.mockImplementationOnce(async () => { throw new Error('Making the sample project failed: HTTP 400 {"errors":{"projectName":"A project with that name already exists."}}'); });
    J.createProject.mockResolvedValueOnce({ key: 'IGO2', id: '2' });
    await call('createSampleProject');
    expect(J.createProject.mock.calls.map((c: any[]) => [c[0].key, c[0].name])).toEqual([['IGO', 'Harlow Mutual desk'], ['IGO2', 'Harlow Mutual desk 2']]);
  });
  it('passes on any other failure at once', async () => {
    J.createProject.mockImplementationOnce(async () => { throw new Error('Making the sample project failed: HTTP 403'); });
    await expect(call('createSampleProject')).rejects.toThrow('HTTP 403');
    expect(J.createProject.mock.calls.length).toBe(1);
  });
  it('records the project in the ledger and loads the sample request into it', async () => {
    const out: any = await call('createSampleProject');
    expect(mem.get('sample:project')).toMatchObject({ key: 'IGO' });
    expect(loadSample).toHaveBeenCalledWith('IGO');
    expect(out.issueKey).toBe('IGO-1');
  });
});

describe('no consent screen on the way to the sample', () => {
  it('asks whether the caller is an admin by the account in the request context, never one from the payload', async () => {
    await call('createSampleProject', { accountId: 'someone-else' });
    expect(J.isSiteAdmin).toHaveBeenCalledWith('p1');
    expect(J.isSiteAdmin).not.toHaveBeenCalledWith('someone-else');
    expect(J.createProject.mock.calls[0][0].leadAccountId).toBe('p1');
  });
  it('makes the project and loads the sample as the app', async () => {
    const actors: string[] = [];
    J.createProject.mockImplementation(async () => { actors.push(jira.currentActor()); return { key: 'IGO', id: '1' }; });
    loadSample.mockImplementationOnce(async (k: string) => { actors.push(jira.currentActor()); return { issueKey: `${k}-1` }; });
    await call('createSampleProject');
    expect(actors).toEqual(['app', 'app']);
    expect(jira.currentActor()).toBe('user');
  });
  it('does not hide a refused project list on a site that has a service desk, so the person is asked to allow access', async () => {
    J.hasServiceDesk.mockResolvedValue(true);
    J.listProjects.mockRejectedValueOnce(new Error('needs authentication'));
    await expect(call('home')).rejects.toThrow('needs authentication');
  });
  it('on a site with no service desk the first screen still opens', async () => {
    J.listProjects.mockRejectedValueOnce(new Error('needs authentication'));
    expect(((await call('home')) as any).projects).toEqual([]);
  });
  it('offers the button from checks that need no consent', async () => {
    const out: any = await call('home');
    expect(out.canMakeSampleProject).toBe(true);
    expect(J.isSiteAdmin).toHaveBeenCalledWith('p1');
    expect(J.isAdmin).not.toHaveBeenCalled();
  });
});

describe('Remove the starter removes the sample project, and only it', () => {
  it('deletes the project the ledger holds when the request is in it and the mark is still there', async () => {
    mem.set('sample:keys', ['IGO-1']);
    mem.set('sample:project', { key: 'IGO', id: '10000', at: 'x' });
    J.projectDescription.mockResolvedValue(`Made by the sample. ${SAMPLE_PROJECT_MARK}`);
    const out: any = await call('removeSample', { issueKey: 'IGO-1' });
    expect(J.deleteProject).toHaveBeenCalledWith('IGO');
    expect(mem.get('sample:project')).toBeUndefined();
    expect(out.message).toMatch(/Removed the project IGO/);
  });
  it('removes only the request while the project holds another one the sample made', async () => {
    mem.set('sample:keys', ['IGO-1', 'IGO-2']);
    mem.set('sample:project', { key: 'IGO', id: '10000', at: 'x' });
    J.projectDescription.mockResolvedValue(SAMPLE_PROJECT_MARK);
    const out: any = await call('removeSample', { issueKey: 'IGO-1' });
    expect(J.deleteProject).not.toHaveBeenCalled();
    expect(mem.get('sample:project')).toBeDefined();
    expect(out.message).toBe('Removed 1 request and 6 files. The project IGO stays, because it holds other requests. Nothing else was touched.');
  });
  it('removes only the request while the project holds a request of anyone else', async () => {
    mem.set('sample:keys', ['IGO-1']);
    mem.set('sample:project', { key: 'IGO', id: '10000', at: 'x' });
    J.projectDescription.mockResolvedValue(SAMPLE_PROJECT_MARK);
    J.projectHasOtherRequests.mockResolvedValue(true);
    await call('removeSample', { issueKey: 'IGO-1' });
    expect(J.projectHasOtherRequests).toHaveBeenCalledWith('IGO', 'IGO-1');
    expect(J.deleteProject).not.toHaveBeenCalled();
  });
  it('leaves a project alone when its mark is gone (someone made it their own)', async () => {
    mem.set('sample:keys', ['IGO-1']);
    mem.set('sample:project', { key: 'IGO', id: '10000', at: 'x' });
    J.projectDescription.mockResolvedValue('Our real project');
    J.hasProjectPermission.mockResolvedValue(true);
    await call('removeSample', { issueKey: 'IGO-1' });
    expect(J.deleteProject).not.toHaveBeenCalled();
  });
  it('leaves a project alone when the request is in another project', async () => {
    mem.set('sample:keys', ['HM-5']);
    mem.set('sample:project', { key: 'IGO', id: '10000', at: 'x' });
    J.getIssue.mockResolvedValue({ key: 'HM-5', attachments: [], labels: [], projectKey: 'HM' });
    J.hasProjectPermission.mockResolvedValue(true);
    await call('removeSample', { issueKey: 'HM-5' });
    expect(J.deleteProject).not.toHaveBeenCalled();
  });
  it('a site with no ledger entry never deletes a project', async () => {
    J.hasProjectPermission.mockResolvedValue(true);
    mem.set('sample:keys', ['HM-5']);
    J.getIssue.mockResolvedValue({ key: 'HM-5', attachments: [], labels: [], projectKey: 'HM' });
    await call('removeSample', { issueKey: 'HM-5' });
    expect(J.deleteProject).not.toHaveBeenCalled();
  });
});

describe('a person who may not delete work items is never sent into a refusal (seen live, 8 Dec 2026)', () => {
  const own = () => { mem.set('sample:keys', ['IGO-1']); mem.set('sample:project', { key: 'IGO', id: '10000', at: 'x' }); J.projectDescription.mockResolvedValue(SAMPLE_PROJECT_MARK); };
  const elsewhere = () => { mem.set('sample:keys', ['HM-5']); J.getIssue.mockResolvedValue({ key: 'HM-5', attachments: [], labels: [], projectKey: 'HM' }); };
  it('a project that holds only the sample goes whole, as the app, with no single delete', async () => {
    own();
    const actors: string[] = [];
    J.deleteProject.mockImplementation(async () => { actors.push(jira.currentActor()); });
    await call('removeSample', { issueKey: 'IGO-1' });
    expect(actors).toEqual(['app']);
    expect(J.deleteIssue).not.toHaveBeenCalled();
    expect(mem.get('sample:keys')).toEqual([]);
  });
  it('only a Jira admin takes the project away', async () => {
    own();
    J.isSiteAdmin.mockResolvedValue(false);
    await expect(call('removeSample', { issueKey: 'IGO-1' })).rejects.toThrow('Only an admin of the site can remove the project the app made');
    expect(J.deleteProject).not.toHaveBeenCalled();
    expect(J.deleteIssue).not.toHaveBeenCalled();
  });
  it('in a project where they cannot delete, it is refused before anything is tried', async () => {
    elsewhere();
    J.hasProjectPermission.mockResolvedValue(false);
    await expect(call('removeSample', { issueKey: 'HM-5' })).rejects.toThrow('You may not delete work items in HM');
    expect(J.deleteIssue).not.toHaveBeenCalled();
    expect(mem.get('sample:keys')).toEqual(['HM-5']);
  });
  it('a refusal by Jira itself is said in words', async () => {
    elsewhere();
    J.hasProjectPermission.mockResolvedValue(true);
    J.deleteIssue.mockRejectedValueOnce(new Error('Deleting the request failed: HTTP 403'));
    await expect(call('removeSample', { issueKey: 'HM-5' })).rejects.toThrow('HM-5 could not be deleted');
    expect(mem.get('sample:keys')).toEqual(['HM-5']);
  });
  it('"Forget the sample" lets go of it and deletes nothing', async () => {
    elsewhere();
    const out: any = await call('forgetSample', { issueKey: 'HM-5' });
    expect(mem.get('sample:keys')).toEqual([]);
    expect(J.deleteIssue).not.toHaveBeenCalled();
    expect(out.message).toContain('Delete it yourself');
    await expect(call('forgetSample', { issueKey: 'HM-9' })).rejects.toThrow('This request was not made by the app');
  });
  it('the refusal shows in the sample banner, beside the button, with the way out', async () => {
    const { readFileSync } = await import('node:fs');
    const panel = readFileSync('apps/in-good-order/static/ui/src/Panel.tsx', 'utf8');
    expect(panel).toContain('{removeError && ');
    expect(panel).toContain("invoke('forgetSample')");
  });
});

describe('the hint on the screen', () => {
  it('names the project the app really makes, and says what Remove keeps', async () => {
    await call('createSampleProject');
    const text = copy(false).homeMakeProjectHint!;
    expect(text).toContain(`named ${J.createProject.mock.calls[0][0].name}`);
    expect(text).toContain('Requests you add are kept');
  });
});

describe('the person who asked can look after the sample project', () => {
  it('gives the clicking account the project admin role, as the app, never an account from the input', async () => {
    const seen: unknown[] = [];
    J.giveProjectAdmin.mockClear();
    J.giveProjectAdmin.mockImplementation(async (key: string, account: string) => void seen.push([key, account, jira.currentActor()]));
    await call('createSampleProject', { accountId: 'someone-else' });
    expect(seen).toEqual([['IGO', 'p1', 'app']]);
  });
});
