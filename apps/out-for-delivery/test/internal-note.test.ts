// On a service project a comment can be seen by the customer. The wake never starts a customer message by itself, and it
// quotes no note that customers cannot already see.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sent: { method: string; path: string; body?: any }[] = [];
let issue: any = null;
let posted: any = { id: '900', jsdPublic: false };
vi.mock('@forge/api', () => {
  const route = (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((out, part, i) => out + part + (i < v.length ? String(v[i]) : ''), '');
  const requestJira = async (path: unknown, init: { method: string; body?: string }) => {
    sent.push({ method: init.method, path: String(path), ...(init.body ? { body: JSON.parse(init.body) } : {}) });
    const body = init.method === 'POST' ? posted : init.method === 'GET' ? issue : {};
    return { ok: true, status: 200, statusText: '', text: async () => JSON.stringify(body) };
  };
  return { default: { asUser: () => ({ requestJira }), asApp: () => ({ requestJira }), fetch: async () => ({}) }, route, fetch: async () => ({}), privacy: {} };
});
vi.mock('@forge/kvs', () => ({ kvs: { get: async () => undefined, set: async () => {}, delete: async () => {} }, WhereConditions: {} }));

const { ports, quotableText } = await import('../server/jira');
const project = (projectTypeKey?: string) => ({ key: 'ITO', ...(projectTypeKey ? { projectTypeKey } : {}) });
const note = (body: string, more: object = {}) => ({ body, ...more });
const withComments = (type: string | undefined) => ({
  fields: {
    summary: 'title', description: 'text', project: project(type),
    comment: { comments: [note('customers see this', { jsdPublic: true }), note('team only note', { jsdPublic: false }), note('nobody says who sees this'), note('for one role', { jsdPublic: true, visibility: { type: 'role', value: 'Developers' } })] },
  },
});

beforeEach(() => { sent.length = 0; posted = { id: '900', jsdPublic: false }; });

describe('what a wake may quote', () => {
  it('on a service project, only comments Jira says customers see', () => {
    const text = quotableText(withComments('service_desk'));
    expect(text).toContain('customers see this');
    for (const hidden of ['team only note', 'nobody says who sees this', 'for one role']) expect(text).not.toContain(hidden);
  });
  it('treats a project whose type is not known as a service project', () => {
    expect(quotableText(withComments(undefined))).not.toContain('team only note');
    expect(quotableText(withComments('customer_service'))).not.toContain('team only note');
  });
  it('on other projects, every comment except one shown to a single role or group', () => {
    const text = quotableText(withComments('software'));
    for (const seen of ['customers see this', 'team only note', 'nobody says who sees this']) expect(text).toContain(seen);
    expect(text).not.toContain('for one role');
  });
});

describe('where the wake comment goes', () => {
  const item = async (type: string) => { issue = { id: '10042', key: 'ITO-1', fields: { summary: 's', status: {}, project: project(type) } }; return ports('app').itemAsApp('10042'); };
  const INTERNAL = [{ key: 'sd.public.comment', value: { internal: true } }];
  it('knows a service project from Jira\'s own answer', async () => {
    expect((await item('service_desk'))!.service).toBe(true);
    expect((await item('software'))!.service).toBe(false);
    expect((await item('business'))!.service).toBe(false);
  });
  it('is an internal note on a service project', async () => {
    await ports('app').comment('10042', 'The fix arrived.', null, true);
    expect(sent.map((s) => s.method)).toEqual(['POST']);
    expect(sent[0].body.properties).toEqual(INTERNAL);
  });
  it('is taken back at once if Jira did not keep it internal', async () => {
    for (const answer of [{ id: '900', jsdPublic: true }, { id: '900' }]) {
      sent.length = 0;
      posted = answer;
      await ports('app').comment('10042', 'The fix arrived.', null, true);
      expect(sent.map((s) => `${s.method} ${s.path}`)).toEqual(['POST /rest/api/3/issue/10042/comment', 'DELETE /rest/api/3/issue/10042/comment/900']);
    }
  });
  it('is an ordinary comment elsewhere, as before', async () => {
    posted = { id: '900', jsdPublic: true };
    await ports('app').comment('10042', 'The fix arrived.', null, false);
    expect(sent.map((s) => s.method)).toEqual(['POST']);
    expect(sent[0].body.properties).toBeUndefined();
  });
});
