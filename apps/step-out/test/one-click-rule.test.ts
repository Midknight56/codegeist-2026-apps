// "Stop the change in Jira": one press puts the rule on a project's own workflow, and one press takes it off. A workflow that other
// projects use is never touched. Only a site admin may ask.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { ruleAri, withRule } from '../src/workflow';

const ARI = ruleAri('dd522e3b-fd42-40af-ae11-3e955b67ae2e', 'ca59f982-5976-46e8-8c3d-25e743c72e39')!;
const answer = () => ({
  statuses: [{ statusReference: '1', statusCategory: 'TODO' }, { statusReference: '10002', statusCategory: 'DONE' }],
  workflows: [{
    id: 'w-1', name: 'STO: Project Management Workflow', description: '', version: { id: 'v', versionNumber: 0 }, statuses: [],
    transitions: [
      { id: '11', name: 'To Do', toStatusReference: '1', validators: [] },
      { id: '31', name: 'Done', toStatusReference: '10002', validators: [{ ruleKey: 'system:other', parameters: {} }] },
    ],
  }],
});

describe('the rule on a workflow', () => {
  it('goes on the steps into Done, beside what was there', () => {
    const body = withRule(answer(), ARI, true, () => 'n')!;
    expect(body.workflows[0].transitions[0].validators).toEqual([]);
    expect(body.workflows[0].transitions[1].validators).toEqual([{ ruleKey: 'system:other', parameters: {} }, { ruleKey: 'forge:expression-validator', parameters: { key: ARI, config: '', id: 'n', disabled: 'false' } }]);
  });
  it('comes off again, leaving what was there', () => {
    const on = withRule(answer(), ARI, true, () => 'n')!;
    const off = withRule(on, ARI, false, () => 'n')!;
    expect(off.workflows[0].transitions[1].validators).toEqual([{ ruleKey: 'system:other', parameters: {} }]);
  });
  it('changes nothing when there is nothing to change', () => {
    expect(withRule(answer(), ARI, false, () => 'n')).toBeNull();
    expect(withRule(withRule(answer(), ARI, true, () => 'n')!, ARI, true, () => 'n')).toBeNull();
  });
});

const site = vi.hoisted(() => ({
  admin: true,
  style: 'classic',
  usages: ['10001'] as string[],
  updated: [] as any[],
}));
vi.mock('../src/jira', async () => {
  const real = await vi.importActual<any>('../src/jira');
  const ok = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
  return {
    ...real,
    jira: async (path: any, init?: any) => {
      const p = String(path.value_ ?? path);
      if (p.endsWith('/permissions/check')) return ok({ globalPermissions: site.admin ? ['ADMINISTER'] : [] });
      if (p.includes('/project/PUR')) return ok({ id: '10001', key: 'PUR', name: 'Purchasing', style: site.style, issueTypes: [{ id: '1' }, { id: '2' }] });
      if (p.endsWith('/workflows')) return ok(answer());
      if (p.includes('/projectUsages')) return ok({ projects: { values: site.usages.map((id) => ({ id })) } });
      if (p.endsWith('/workflows/update')) { site.updated.push(JSON.parse(init.body)); return ok({}); }
      return ok({}, 404);
    },
  };
});
vi.mock('@forge/api', async () => {
  const real = await vi.importActual<any>('@forge/api');
  return { ...real, getAppContext: () => ({ appAri: { appId: 'dd522e3b-fd42-40af-ae11-3e955b67ae2e' }, environmentAri: { environmentId: 'ca59f982-5976-46e8-8c3d-25e743c72e39' } }) };
});

describe('one press', () => {
  beforeEach(() => { site.admin = true; site.style = 'classic'; site.usages = ['10001']; site.updated = []; });
  const press = async (on = true) => (await import('../src/rulesetup')).setRule('me', 'PUR', on);

  it('adds the rule once for a workflow two work types share, and says what it did', async () => {
    expect(await press()).toEqual({ ok: true, message: 'Done. In Purchasing, a person who stepped out can no longer move a work item into Done.' });
    expect(site.updated).toHaveLength(1);
  });
  it('is for a site admin only', async () => {
    site.admin = false;
    await expect(press()).rejects.toThrow('Only a site admin');
    expect(site.updated).toEqual([]);
  });
  it('leaves a workflow other projects use, and says to add it by hand', async () => {
    site.usages = ['10001', '10002'];
    const out = await press();
    expect(out.ok).toBe(false);
    expect(out.message).toBe('Nothing was changed. The workflow "STO: Project Management Workflow" is also used by other projects. Add the rule there by hand, if all of them should have it.');
    expect(site.updated).toEqual([]);
  });
  it('says so for a team managed project, which keeps its workflow to itself', async () => {
    site.style = 'next-gen';
    const out = await press();
    expect(out).toEqual({ ok: false, message: 'Nothing was changed. Purchasing is a team managed project. Add the rule in its own workflow editor.' });
  });
  it('takes no project key that is not a key', async () => {
    await expect((await import('../src/rulesetup')).setRule('me', '../x', true)).rejects.toThrow('Pick a project');
  });
});

describe('where it is offered', () => {
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
  it('in the setup steps, three of them, numbered', () => {
    const page = read('../static/ui/src/Page.tsx');
    expect(page).toContain('Set up in 3 steps');
    expect(page).toContain("invoke('workflowRule'");
  });
  it('the project the app makes has the rule from the start', () => {
    expect(read('../src/resolvers.ts').split("resolver.define('makeSampleProject'")[1].split('resolver.define(')[0]).toContain('applyRule(');
  });
  it('a list of projects is given to a site admin only', () => {
    expect(read('../src/resolvers.ts').split("resolver.define('ruleProjects'")[1].split('resolver.define(')[0]).toContain('isSiteAdmin');
  });
});
