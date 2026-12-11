// The agent actions answer cleanly and show names, never account ids.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const panelFor = vi.fn();
vi.mock('../src/panel', async (orig) => ({ ...(await orig<typeof import('../src/panel')>()), panelFor: (...a: unknown[]) => panelFor(...a) }));
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  return { ...real, jira: async (p: any) => ({ ok: true, status: 200, json: async () => (String(p.value_ ?? p.value).includes('/user/search') ? [{ accountId: 'acc-omar', displayName: 'Omar', accountType: 'atlassian' }, { accountId: 'acc-bot', displayName: 'Bot', accountType: 'app' }] : {}) }) };
});

import { declareInterest, explainRoute, mustIStepOutAction, routeIsValid, whoCanApprove } from '../src/actions';
import { handler } from '../src/resolvers';

const ctx = { principal: { accountId: 'me-1' } };
const view = { counterparty: 'Acme', approvers: [], needed: 1, line: '', decides: [], valid: true, couldNotRead: null, viewerIsKeeper: false, mustStepOut: false };
const call = (functionKey: string, payload: object = {}, accountId = 'me-1') => handler({ call: { functionKey, payload }, context: {} } as any, { principal: { accountId } } as any);

beforeEach(() => { mem.clear(); panelFor.mockReset(); panelFor.mockResolvedValue(view); });

describe('the work item key and clean answers', () => {
  it('takes the key from the context Forge passes beside the inputs', async () => {
    for (const context of [{ ...ctx, jira: { issueKey: 'PUR-7' } }, { ...ctx, extension: { issue: { key: 'PUR-7' } } }]) {
      panelFor.mockClear();
      await whoCanApprove({}, context);
      expect(panelFor).toHaveBeenCalledWith('PUR-7', 'me-1');
    }
  });
  it('a work item that cannot be read gives a sentence, not a crash', async () => {
    panelFor.mockRejectedValue(new Error('Reading the work item failed: HTTP 404'));
    for (const fn of [whoCanApprove, routeIsValid, explainRoute]) expect(await fn({ issueKey: 'PUR-9' }, ctx)).toBe('Could not answer. Work item PUR-9 could not be read. Check the key and that you may see it.');
  });
  it('a read never says "Not saved"', async () => {
    for (const fn of [whoCanApprove, routeIsValid, explainRoute, mustIStepOutAction]) {
      expect(await fn({}, ctx)).toMatch(/^Could not answer\./);
      expect(await fn({}, {})).toMatch(/^Could not answer\. No signed in person/);
    }
  });
});

describe('declare-interest', () => {
  const good = { counterparty: 'Acme', kind: 'ownership', since: '2026-03-03' };
  it('returns the saved fields and a source', async () => {
    const out = await declareInterest({ ...good, share: 12 }, ctx);
    expect(out).toMatch(/"saved": ?true/);
    expect(out).toContain('Acme');
    expect(out).toContain('My declarations');
  });
  it('does not turn blanks or true and false into a share', async () => {
    for (const share of ['   ', true, false]) {
      expect(await declareInterest({ ...good, share }, ctx), String(share)).toMatch(/^Not saved\./);
    }
    expect(mem.get('decl:me-1')).toBeUndefined();
  });
  it('the screen refuses the same', async () => {
    await expect(call('addDeclaration', { ...good, share: '  ' })).rejects.toThrow(/share/i);
    await expect(call('addDeclaration', { ...good, share: true })).rejects.toThrow(/share/i);
  });
});

describe('the keeper can work without the agent', () => {
  it('finds people by name, for the keeper only, and leaves apps out', async () => {
    await expect(call('findPeople', { query: 'om' })).rejects.toThrow('Only the keeper');
    mem.set('keepers', ['me-1']);
    expect(await call('findPeople', { query: 'om' })).toEqual({ people: [{ accountId: 'acc-omar', name: 'Omar' }] });
  });
});

describe('the deputy list shows names, never account ids', () => {
  it('the register answers with a name for everyone on the deputy and keeper lists', async () => {
    mem.set('keepers', ['me-1']);
    mem.set('dep:acc-dana', ['acc-omar']);
    const out: any = await call('register', {});
    expect(Object.keys(out.names).sort()).toEqual(['acc-dana', 'acc-omar', 'me-1']);
  });
});
