// The yes is enforced inside Jira too: a workflow validator on the request work item refuses a status change until the
// package version is approved. The rule is a function of the app that reads the app's own storage. It once was a Jira
// expression over the stored value `bi.approval` on the work item, which anyone who may edit the work item can write.
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const site = vi.hoisted(() => ({ kv: new Map<string, unknown>(), summary: 'Approve garden-seed-index 1.0.1', jira: [] as string[], jiraStatus: 200, kvDown: false }));
vi.mock('@forge/kvs', () => ({
  kvs: {
    get: async (k: string) => { if (site.kvDown) throw new Error('storage is down'); return structuredClone(site.kv.get(k)); },
    set: async (k: string, v: unknown) => void site.kv.set(k, structuredClone(v)),
    delete: async (k: string) => void site.kv.delete(k),
    query: () => {
      let prefix = '';
      const q = { where: (_p: string, c: { values: string[] }) => { prefix = c.values[0]; return q; }, limit: () => q, cursor: () => q,
        getMany: async () => { if (site.kvDown) throw new Error('storage is down'); return { results: [...site.kv].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value: structuredClone(value) })) }; } };
      return q;
    },
  },
  WhereConditions: { beginsWith: (v: string) => ({ condition: 'BEGINS_WITH', values: [v] }) },
}));
vi.mock('@forge/resolver', () => ({ default: class { define() {} getDefinitions() { return {}; } } }));
vi.mock('@forge/api', () => {
  const route = (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((a, x, i) => a + x + (i < v.length ? String(v[i]) : ''), '');
  const requestJira = async (path: string) => {
    site.jira.push(String(path));
    return { ok: site.jiraStatus < 400, status: site.jiraStatus, statusText: '', text: async () => JSON.stringify({ fields: { summary: site.summary } }) };
  };
  return { default: { asApp: () => ({ requestJira }), asUser: () => ({ requestJira }) }, route, fetch: async () => ({}), privacy: {} };
});

const manifest = fs.readFileSync(path.join(__dirname, '..', 'manifest.yml'), 'utf8').replace(/\r\n/g, '\n');
const block = manifest.slice(manifest.indexOf('  jira:workflowValidator:'), manifest.indexOf('  jira:globalPage:'));
const server = async () => (await import('../server/index')) as any;
const approval = (over: object = {}) => ({ name: 'garden-seed-index', version: '1.0.1', fingerprint: 'sha512-abc', state: 'approved', reasons: {}, approver: 'Dana Okafor', at: '2026-12-09T00:00:00Z', ...over });
const store = async (name: 'approvals' | 'requests', list: object[]) => {
  const { listStore } = await import('../server/store');
  const { kvs } = await import('@forge/kvs');
  await listStore(kvs as any).write(`bi:${name}`, list as any);
};
const move = async (over: object = {}) => (await server()).approvedValidator({ issue: { key: 'BI-1', id: '10001' }, user: { accountId: 'acc-1' }, ...over });
const REFUSED = 'This package version is not approved in Before Install. Open the request there and approve it first.';

beforeEach(() => { site.kv.clear(); site.jira.length = 0; site.summary = 'Approve garden-seed-index 1.0.1'; site.jiraStatus = 200; site.kvDown = false; });

describe('the workflow validator', () => {
  it('is a function of the app, not an expression over the work item', () => {
    expect(block).toContain('key: bi-approved');
    expect(block).toMatch(/function: bi-approved-fn/);
    expect(block).not.toContain('expression:');
    expect(block).not.toContain('bi.approval');
    expect(manifest).toMatch(/- key: bi-approved-fn\n\s+handler: index\.approvedValidator/);
  });
  it('lets the change through when the app holds an approval for that package and version', async () => {
    await store('approvals', [approval()]);
    expect(await move()).toEqual({ result: true });
  });
  it('refuses a work item that only carries the stored value, however it reads', async () => {
    // the value sits on the work item; the app's own record holds nothing. The rule never asks the work item for it
    expect(await move()).toEqual({ result: false, errorMessage: REFUSED });
    expect(site.jira.every((p) => !p.includes('properties'))).toBe(true);
  });
  it('refuses a refusal that replaced the approval, and an approval with no fingerprint', async () => {
    await store('approvals', [approval({ state: 'replaced' }), approval({ state: 'refused' })]);
    expect((await move()).result).toBe(false);
    await store('approvals', [approval({ fingerprint: '' })]);
    expect((await move()).result).toBe(false);
  });
  it('refuses another version or package than the work item asks about', async () => {
    await store('approvals', [approval({ version: '1.0.0' }), approval({ name: 'garden-utils' })]);
    expect((await move()).result).toBe(false);
    await store('approvals', [approval()]);
    site.summary = 'Approve garden-seed-index 1.0.10';
    expect((await move()).result).toBe(false);
  });
  it('refuses a request whose title was changed to name an approved package', async () => {
    await store('approvals', [approval()]);
    await store('requests', [{ name: 'garden-utils', version: '9.9.9', workItem: 'BI-1', state: 'requested' }]);
    expect((await move()).result).toBe(false);
  });
  it('judges the title the move itself sets', async () => {
    await store('approvals', [approval()]);
    expect((await move({ modifiedFields: { summary: 'Approve left-pad 9.9.9' } })).result).toBe(false);
  });
  it('holds the move when it cannot check', async () => {
    await store('approvals', [approval()]);
    site.jiraStatus = 500;
    expect((await move()).result).toBe(false);
    site.jiraStatus = 200;
    site.kvDown = true;
    expect((await move()).result).toBe(false);
    expect((await move()).errorMessage).toContain('could not check');
    expect(await (await server()).approvedValidator({})).toMatchObject({ result: false });
  });
  it('still answers when the site has used its month, so an approval still lets a move through', async () => {
    await store('approvals', [approval()]);
    const { monthKey } = await import('@cg/kit');
    site.kv.set(`meter:${monthKey(new Date())}:gbSeconds`, 10_000);
    expect((await move()).result).toBe(true);
  });
});
