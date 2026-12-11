// The question put to Jira before a person changes what a work item tracks: may this person edit it? It is asked as the
// person, and anything but a clear yes is a no.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const asked: { who: string; path: string; body?: unknown }[] = [];
let answer: { status: number; body: unknown } | Error = { status: 200, body: {} };
const reply = (who: string) => async (path: unknown, init?: { body?: string }) => {
  asked.push({ who, path: String(path), ...(init?.body ? { body: JSON.parse(init.body) } : {}) });
  if (answer instanceof Error) throw answer;
  const { status, body } = answer;
  return { ok: status < 300, status, statusText: '', text: async () => JSON.stringify(body) };
};
vi.mock('@forge/api', () => {
  const route = (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((out, part, i) => out + part + (i < v.length ? String(v[i]) : ''), '');
  return { default: { asUser: () => ({ requestJira: reply('user') }), asApp: () => ({ requestJira: reply('app') }), fetch: async () => ({}) }, route, fetch: async () => ({}), privacy: {} };
});
vi.mock('@forge/kvs', () => ({ kvs: { get: async () => undefined, set: async () => {}, delete: async () => {} }, WhereConditions: {} }));

const { ports, writingsOf } = await import('../server/jira');
const may = (havePermission: boolean) => ({ status: 200, body: { permissions: { EDIT_ISSUES: { havePermission } } } });

beforeEach(() => { asked.length = 0; });

describe('may this person edit the work item', () => {
  it('asks Jira as the person, about that work item', async () => {
    answer = may(true);
    expect(await ports('user').canEdit('10042')).toBe(true);
    expect(asked).toEqual([{ who: 'user', path: '/rest/api/3/mypermissions?issueId=10042&permissions=EDIT_ISSUES' }]);
  });
  it('says no to a person who can only look', async () => {
    answer = may(false);
    expect(await ports('user').canEdit('10042')).toBe(false);
  });
  it('says no when Jira does not answer clearly', async () => {
    for (const a of [{ status: 500, body: {} }, { status: 403, body: {} }, { status: 200, body: {} }, new Error('network')]) {
      answer = a;
      expect(await ports('user').canEdit('10042')).toBe(false);
    }
  });
});

describe('may the person who wrote a comment edit the work item', () => {
  const yes = { status: 200, body: { projectPermissions: [{ permission: 'EDIT_ISSUES', issues: [10042], projects: [] }] } };
  it('asks Jira as the app, about that account and that work item', async () => {
    answer = yes;
    expect(await ports('app').writerMayEdit('acc-9', '10042')).toBe(true);
    expect(asked).toEqual([{ who: 'app', path: '/rest/api/3/permissions/check', body: { accountId: 'acc-9', projectPermissions: [{ permissions: ['EDIT_ISSUES'], issues: [10042] }] } }]);
  });
  it('takes only a clear yes', async () => {
    for (const a of [{ status: 200, body: { projectPermissions: [{ permission: 'EDIT_ISSUES', issues: [], projects: [] }] } }, { status: 200, body: {} }, { status: 403, body: {} }, new Error('network')]) {
      answer = a;
      expect(await ports('app').writerMayEdit('acc-9', '10042')).toBe(false);
    }
    answer = yes;
    expect(await ports('app').writerMayEdit('', '10042')).toBe(false);
  });
});

describe('who wrote each piece of a work item', () => {
  const who = (accountId: string) => ({ accountId });
  const issue = (histories: unknown[]) => ({
    fields: {
      summary: 'a summary', description: 'a description', creator: who('maker'),
      comment: { comments: [{ body: 'one', author: who('a'), updateAuthor: who('a') }, { body: 'two', author: who('a'), updateAuthor: who('b') }, { body: 'three' }] },
    },
    changelog: { histories },
  });
  it('is the creator for a title and text nobody changed, and each comment names its writer and its last editor', () => {
    expect(writingsOf(issue([])).map((p) => p.by)).toEqual([['maker'], ['maker'], ['a'], ['a', 'b'], []]);
  });
  it('is whoever last changed the title or the text', () => {
    const histories = [
      { created: '2026-12-02T00:00:00Z', author: who('late'), items: [{ field: 'description', fieldId: 'description' }] },
      { created: '2026-12-01T00:00:00Z', author: who('early'), items: [{ field: 'description', fieldId: 'description' }, { field: 'summary', fieldId: 'summary' }] },
      { created: '2026-12-03T00:00:00Z', author: who('other'), items: [{ field: 'status', fieldId: 'status' }] },
    ];
    expect(writingsOf(issue(histories)).slice(0, 2).map((p) => p.by)).toEqual([['early'], ['late']]);
  });
});
