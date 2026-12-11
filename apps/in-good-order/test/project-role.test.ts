// The call that gives the person the admin role of the project the app made. Jira's `admin` mark picks it where there is one. The
// projects these templates make carry no mark (seen live, 8 Dec 2026), so then the role named Administrators. A refusal must not
// stop the sample.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: { method: string; path: string; body?: unknown }[] = [];
let grant = 200;
let roles: { id: number; name: string; admin: boolean }[] = [];
vi.mock('@forge/api', async (orig) => {
  const real: any = await orig();
  const answer = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
  const requestJira = async (r: any, init?: any) => {
    const path = String(r.value_ ?? r.value ?? r);
    calls.push({ method: init?.method ?? 'GET', path, body: init?.body ? JSON.parse(init.body) : undefined });
    if (path.endsWith('/roledetails')) return answer(200, roles);
    return answer(grant, {});
  };
  return { ...real, default: { asApp: () => ({ requestJira }), asUser: () => ({ requestJira }) } };
});

import { giveProjectAdmin, withApp } from '../src/jira';

beforeEach(() => {
  calls.length = 0;
  grant = 200;
  roles = [{ id: 10005, name: 'Service Desk Team', admin: false }, { id: 10002, name: 'Administrators', admin: false }];
});

describe('giveProjectAdmin', () => {
  it('adds the account to the Administrators role when no role carries the admin mark', async () => {
    await withApp(() => giveProjectAdmin('IGO', 'p1'));
    expect(calls[1]).toEqual({ method: 'POST', path: '/rest/api/3/project/IGO/role/10002', body: { user: ['p1'] } });
  });
  it('takes the role Jira marks as admin before any name', async () => {
    roles = [{ id: 10002, name: 'Administrators', admin: false }, { id: 10100, name: 'Administrator', admin: true }];
    await withApp(() => giveProjectAdmin('IGO', 'p1'));
    expect(calls[1].path).toBe('/rest/api/3/project/IGO/role/10100');
  });
  it('does not throw when Jira refuses', async () => {
    grant = 403;
    await expect(withApp(() => giveProjectAdmin('IGO', 'p1'))).resolves.toBeUndefined();
    expect(calls.length).toBe(2);
  });
});
