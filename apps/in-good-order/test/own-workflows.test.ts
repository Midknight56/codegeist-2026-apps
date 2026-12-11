// Which workflows are this project's own is read from Jira's schemes. The fake Jira here sits behind the REAL `route` of @forge/api, which
// percent-encodes every text put into a query ("=" and "&" included), and it answers 400 the way Jira does when no projectId arrives.
// (A first version built "projectId=1&projectId=2" as text: Jira got no projectId and refused, live, 9 Dec 2026.)
import { describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';

const { seen } = vi.hoisted(() => ({ seen: [] as string[] }));
vi.mock('@forge/kvs', () => ({ kvs: { get: async () => undefined, set: async () => {}, delete: async () => {} } }));
vi.mock('@forge/api', async (orig) => {
  const real: any = await orig();
  const ok = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
  const requestJira = async (r: any) => {
    const path = String(r.value_ ?? r.value ?? r);
    seen.push(path);
    const url = new URL(path, 'https://site.example');
    if (url.pathname === '/rest/api/3/workflowscheme') {
      return ok({ isLast: true, values: [
        { id: 21, defaultWorkflow: 'jira', issueTypeMappings: { '10002': 'LGSD: default', '10031': 'LGSD: simple' } },
        { id: 12, defaultWorkflow: 'jira', issueTypeMappings: { '10002': 'Shared flow' } },
      ] });
    }
    if (url.pathname === '/rest/api/3/project/search') return ok({ isLast: true, values: [{ id: '10019' }, { id: '10190' }, { id: '10010' }] });
    if (url.pathname === '/rest/api/3/workflowscheme/project') {
      const asked = url.searchParams.getAll('projectId');
      if (asked.length === 0) return ok({ errorMessages: [], errors: { projectId: 'The ID of a project has to be provided.' } }, 400);
      const of: Record<string, [number, string[]]> = { '10019': [21, ['10019']], '10190': [12, ['10190', '10010']], '10010': [12, ['10190', '10010']] };
      return ok({ values: asked.filter((id) => of[id]).map((id) => ({ projectIds: of[id][1], workflowScheme: { id: of[id][0] } })) });
    }
    return ok({}, 404);
  };
  const api = { asApp: () => ({ requestJira }), asUser: () => ({ requestJira }) };
  return { ...real, default: api, ...api };
});

import { ownWorkflows } from '../src/jira';

describe('which workflows are only this project\'s', () => {
  it('sends the project ids as separate projectId parameters, which Jira can read', async () => {
    seen.length = 0;
    await ownWorkflows(['LGSD: default'], '10019');
    const asked = seen.find((p) => p.startsWith('/rest/api/3/workflowscheme/project'))!;
    expect(asked).toBeTruthy();
    expect(new URL(asked, 'https://site.example').searchParams.getAll('projectId')).toEqual(['10019', '10190', '10010']);
    expect(asked).not.toContain('%3D');
    expect(asked).not.toContain('%26');
  });
  it('a workflow only this project uses is its own, whatever its name says (the key was renamed)', async () => {
    expect([...(await ownWorkflows(['LGSD: default', 'LGSD: simple'], '10019'))].sort()).toEqual(['LGSD: default', 'LGSD: simple']);
  });
  it('a workflow in a scheme that another project uses too is left alone', async () => {
    expect([...(await ownWorkflows(['Shared flow'], '10019'))]).toEqual([]);
    expect([...(await ownWorkflows(['Shared flow'], '10190'))]).toEqual([]);
  });
});

describe('the live run of the press is written down', () => {
  const LIVE = new URL('../../../docs/reports/in-good-order/selftest-press-live.json', import.meta.url);
  const live = existsSync(LIVE) ? JSON.parse(readFileSync(LIVE, 'utf8')) : null;
  const script = readFileSync(new URL('../../../tools/test-run-bz.py', import.meta.url), 'utf8');
  it('was not on, was pressed, was read back from Jira, and the project was put back', ({ skip }) => {
    skip(!live, 'needs docs/reports/in-good-order/selftest-press-live.json, a working file that is not in the public copy');
    expect(live.ok).toBe(true);
    expect(live.steps.map((s: any) => s.ok)).toEqual([true, true, true, true, true]);
    expect(live.steps[1].detail).toContain("The rule is on this project's workflow.");
  });
  it('the test run script writes it into TEST-RUN.md', () => {
    expect(script).toContain('selftest-press-live.json');
    expect(script).toContain('## Live check of the admin press "Add the workflow rule"');
  });
});
