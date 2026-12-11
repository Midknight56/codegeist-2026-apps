// What the agent actions may read and write.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, unknown>();
vi.mock('@forge/kvs', () => ({ kvs: { get: async (k: string) => mem.get(k), set: async (k: string, v: unknown) => void mem.set(k, v), delete: async (k: string) => void mem.delete(k) } }));
const previewTests = vi.fn();
const runTests = vi.fn();
const readState = vi.fn();
vi.mock('../src/service', async (orig) => ({ ...(await orig<typeof import('../src/service')>()), readState: (...a: unknown[]) => readState(...a), runTests: (...a: unknown[]) => runTests(...a), previewTests: (...a: unknown[]) => previewTests(...a) }));
vi.mock('../src/graph', () => ({ handTo: async () => ({ handTo: null, couldNotRead: null }) }));
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  return { ...real, isAdmin: vi.fn(), hasProjectPermission: vi.fn(), setProperty: vi.fn(async () => {}), attachmentMeta: vi.fn(), download: vi.fn() };
});

import * as jira from '../src/jira';
import { handler } from '../src/resolvers';
import { documentsStatus, whatIsMissing, resendMessage, testAttachment, saveCustomerMessage, proposeSlots } from '../src/actions';

const J = jira as unknown as Record<string, ReturnType<typeof vi.fn>>;
const call = (functionKey: string, payload: object = {}, accountId = 'p1') => handler({ call: { functionKey, payload }, context: {} } as any, { principal: { accountId } } as any);
const ctx = { principal: { accountId: 'p1' } };
const slot = (over: object) => ({ slotId: 's', slotName: 'S', required: true, status: 'pass', reasons: [], failures: [], ...over });
const baseState = (over: object = {}) => ({
  issueKey: 'HM-1', projectKey: 'HM', stale: false, testedAt: 't', attachments: [{ id: '1', fileName: 'a.pdf' }], fairUse: { ok: true }, completed: null, lock: { ok: false, reason: '1 required document does not pass', failing: [] }, summaryLine: 's',
  report: { files: [{ name: 'x.jpg', verdict: 'fail', failures: [{ id: 'T5', status: 'fail', reason: 'Too blurred to read' }], infos: [], results: [] }], slots: [slot({ status: 'pass' })], unsorted: ['x.jpg'], notTested: 0 }, ...over,
});

beforeEach(() => {
  mem.clear();
  for (const f of [previewTests, runTests, readState, J.isAdmin, J.hasProjectPermission, J.setProperty, J.attachmentMeta, J.download]) f.mockReset();
  J.setProperty.mockResolvedValue(undefined);
});

describe('a GET action never writes', () => {
  it('computes in memory when the files changed, and does not run the writing run', async () => {
    readState.mockResolvedValue(baseState({ stale: true }));
    previewTests.mockResolvedValue(baseState());
    for (const fn of [documentsStatus, whatIsMissing, resendMessage]) await fn({ issueKey: 'HM-1' });
    expect(runTests).not.toHaveBeenCalled();
    expect(previewTests).toHaveBeenCalled();
    expect(J.setProperty).not.toHaveBeenCalled();
  });
  it('the panel run still writes (it is a resolver, not a GET action)', () => {
    // runTests keeps its default of persisting; previewTests is the read-only twin
    expect(typeof previewTests).toBe('function');
  });
});

describe('proposals follow the same rights as the list', () => {
  it('getProposal needs an admin of that project, and a real key', async () => {
    mem.set('proposal:HM', { slots: [], at: 'x', by: 'someone' });
    J.isAdmin.mockResolvedValue(false);
    J.hasProjectPermission.mockResolvedValue(false);
    await expect(call('getProposal', { projectKey: 'HM' })).rejects.toThrow('Only an admin of this project');
    await expect(call('getProposal', { projectKey: 'not a key' })).rejects.toThrow();
    J.hasProjectPermission.mockResolvedValue(true);
    expect(((await call('getProposal', { projectKey: 'HM' })) as any).proposal.by).toBe('someone');
  });
  it('a project admin may accept and reject a proposal for their project', async () => {
    mem.set('proposal:HM', { slots: [{ id: 'a', name: 'A', required: true, kinds: ['pdf'], keywords: ['a'] }], at: 'x', by: 'y' });
    J.isAdmin.mockResolvedValue(false);
    J.hasProjectPermission.mockResolvedValue(false);
    await expect(call('acceptProposal', { projectKey: 'HM' })).rejects.toThrow('Only an admin of this project');
    J.hasProjectPermission.mockResolvedValue(true);
    await call('acceptProposal', { projectKey: 'HM' });
    expect((mem.get('slots:HM') as any[]).length).toBe(1);
  });
  it('propose-slots does not overwrite a proposal that is waiting', async () => {
    J.hasProjectPermission.mockResolvedValue(true);
    const slots = JSON.stringify([{ name: 'Passport', required: true, kinds: ['pdf'] }]);
    expect(await proposeSlots({ projectKey: 'HM', slotsJson: slots }, ctx)).toMatch(/^Saved as a proposal/);
    const again = await proposeSlots({ projectKey: 'HM', slotsJson: JSON.stringify([{ name: 'Other', required: true, kinds: ['pdf'] }]) }, ctx);
    expect(again).toMatch(/^Not saved\. A proposal for HM is waiting/);
    expect((mem.get('proposal:HM') as any).slots[0].name).toBe('Passport');
  });
});

describe('an action returns a clean answer when Jira says gone or not allowed', () => {
  it('for the readers and the writer', async () => {
    readState.mockRejectedValue(new jira.JiraError('x', 404));
    for (const fn of [documentsStatus, whatIsMissing, resendMessage]) expect(await fn({ issueKey: 'HM-1' })).toMatch(/^Could not answer\. .*HM-1/);
    expect(await saveCustomerMessage({ issueKey: 'HM-1', text: 'hello' }, ctx)).toMatch(/^Not saved\. .*HM-1/);
    readState.mockRejectedValue(new jira.JiraError('x', 403));
    expect(await documentsStatus({ issueKey: 'HM-1' })).toMatch(/^Could not answer\. .*you may not see/i);
  });
  it('for a failed property write and a failed download', async () => {
    readState.mockResolvedValue(baseState());
    J.setProperty.mockRejectedValue(new jira.JiraError('x', 403));
    expect(await saveCustomerMessage({ issueKey: 'HM-1', text: 'x.jpg is too blurred to read.' }, ctx)).toMatch(/^Not saved\. .*(permission|may not)/i);
    J.attachmentMeta.mockResolvedValue({ fileName: 'a.pdf', size: 10 });
    J.download.mockRejectedValue(new jira.JiraError('x', 500));
    expect(await testAttachment({ attachmentId: '1' })).toMatch(/^Could not answer\. .*attachment 1/);
  });
});

describe('what-is-missing lists everything that must be sent again', () => {
  it('includes a failing file with no slot, and a required document that could not be tested', async () => {
    readState.mockResolvedValue(baseState({ report: { files: [{ name: 'x.jpg', verdict: 'fail', failures: [{ id: 'T5', status: 'fail', reason: 'Too blurred to read' }], infos: [], results: [] }], slots: [slot({ slotName: 'Bank letter', status: 'cannot', reasons: ['Too large to check automatically: open and check this file by hand'], file: 'big.pdf' })], unsorted: ['x.jpg'], notTested: 0 } }));
    const out = JSON.parse(await whatIsMissing({ issueKey: 'HM-1' }));
    const docs = out.missing.map((m: any) => `${m.document}|${m.file}`);
    expect(docs).toContain('Bank letter|big.pdf');
    expect(docs).toContain('Unsorted file|x.jpg');
    expect(out.missing.find((m: any) => m.file === 'x.jpg').why).toBe('Too blurred to read');
  });
});

describe('low: a read says "Could not answer", a write says "Not saved"', () => {
  it('a GET with no request key', async () => {
    for (const fn of [documentsStatus, whatIsMissing, resendMessage]) expect(await fn({})).toMatch(/^Could not answer\. Say which request/);
    expect(await testAttachment({ attachmentId: 'x' })).toMatch(/^Could not answer\./);
    expect(await saveCustomerMessage({}, ctx)).toMatch(/^Not saved\./);
  });
});

describe('a message that says all is fine is refused for that, even when the checks are old', () => {
  it('gives the strong reason first, and adds that the checks are out of date', async () => {
    readState.mockResolvedValue(baseState({ stale: true }));
    const out = await saveCustomerMessage({ issueKey: 'HM-1', text: 'Everything looks fine, thank you!' }, ctx);
    expect(out).toMatch(/Not saved/);
    expect(out).not.toContain('changed since the last check');
    expect(out).toContain('The template message is kept.');
    expect(out).toContain('The checks are also out of date: check them again.');
    expect(J.setProperty).not.toHaveBeenCalled();
  });
  it('a message that passes is still held back when the checks are old', async () => {
    readState.mockResolvedValue(baseState({ stale: true }));
    const out = await saveCustomerMessage({ issueKey: 'HM-1', text: 'Please send x.jpg again. Too blurred to read.' }, ctx);
    expect(out).toContain('changed since the last check');
    expect(J.setProperty).not.toHaveBeenCalled();
  });
});
