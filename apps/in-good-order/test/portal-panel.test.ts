// Seen live in production (7 Dec 2026): the customer's "Your documents" panel showed "There was an error invoking the function - No
// request is open". A portal panel gets the request as `extension.request.key`, not as `extension.issue.key`
// (Atlassian: Jira Service Management portal request detail panel, extension context). Written first.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const portalView = vi.fn();
vi.mock('../src/portal', () => ({ portalView: (...a: unknown[]) => portalView(...a), queueRows: async () => [] }));
vi.mock('@forge/kvs', () => ({ kvs: { get: async () => undefined, set: async () => {}, delete: async () => {} } }));
const asked: string[] = [];
vi.mock('@forge/api', async (orig) => {
  const real: any = await orig();
  const requestJira = async (r: any) => {
    const path = String(r.value_ ?? r.value ?? r);
    asked.push(path);
    const body = path.includes('typeKey=service_desk')
      ? { values: [{ key: 'HM', name: 'Harlow desk' }] }
      : { values: [{ key: 'FCDEMO', name: 'Fair Count starter' }, { key: 'HM', name: 'Harlow desk' }] };
    return { ok: true, status: 200, json: async () => body, text: async () => '' };
  };
  return { ...real, default: { asUser: () => ({ requestJira }), asApp: () => ({ requestJira }) } };
});

import { handler } from '../src/resolvers';
import { listProjects } from '../src/jira';

const view = { tested: true, allIn: false, slots: [], message: 'Please send these again', seenBefore: [] };
const portal = (extension: object, payload: object = {}) => handler({ call: { functionKey: 'portal', payload }, context: { extension } } as any, { principal: { accountId: 'customer-1' } } as any) as Promise<any>;
const IN_PORTAL = { type: 'jiraServiceManagement:portalRequestDetailPanel', portal: { id: 4 }, request: { key: 'IGO-3', typeId: 12 }, location: 'https://x/servicedesk/customer/portal/4/IGO-3' };
const PLAIN = 'Your documents cannot be shown here right now. Open the request again in a moment.';

beforeEach(() => { portalView.mockReset(); portalView.mockResolvedValue(view); asked.length = 0; });

describe('the customer portal panel', () => {
  it('finds the request in the portal\'s own context', async () => {
    expect(await portal(IN_PORTAL)).toEqual(view);
    expect(portalView).toHaveBeenCalledWith('IGO-3');
  });
  it('answers with a plain sentence, not an error, when there is no request to read, and logs only the names of what it was given', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const out = await portal({ type: 'jiraServiceManagement:portalRequestDetailPanel', portal: { id: 4 }, somethingElse: { secretish: 'IGO-3' } });
    expect(out).toMatchObject({ note: PLAIN, tested: false, slots: [], message: null });
    expect(portalView).not.toHaveBeenCalled();
    const line = log.mock.calls.map((c) => String(c[0])).join('\n');
    expect(line).toContain('somethingElse(secretish)');
    expect(line).not.toContain('IGO-3');
    expect(line).not.toContain('customer-1');
    log.mockRestore();
  });
  it('says the same plain sentence, and nothing about any document, for a request the person may not see', async () => {
    portalView.mockRejectedValue(new Error('You cannot see this request'));
    expect(await portal(IN_PORTAL)).toEqual({ tested: false, allIn: false, slots: [], message: null, seenBefore: [], note: PLAIN });
  });
  it('lets any other failure through, so Jira can still ask the person to allow access', async () => {
    portalView.mockRejectedValue(new Error('NEEDS_AUTHENTICATION_ERR'));
    await expect(portal(IN_PORTAL)).rejects.toThrow('NEEDS_AUTHENTICATION_ERR');
  });
  it('the screen never prints what the call answered with', () => {
    const tsx = readFileSync(new URL('../static/ui/src/Portal.tsx', import.meta.url), 'utf8');
    expect(tsx).not.toContain('e?.message');
    expect(tsx).toContain('v.note');
    expect(tsx).toContain(PLAIN);
  });
});

describe('the project picker for the first request', () => {
  it('offers a service project first when the site has one', async () => {
    expect((await listProjects()).map((p) => p.key)).toEqual(['HM', 'FCDEMO']);
  });
});
