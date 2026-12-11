// Before Install's Rovo actions and MCP tools. The agent never changes a verdict and never calls anything safe.
import { beforeEach, describe, expect, it } from 'vitest';
import * as A from '../server/rovo';
import { analyse, createRegistry, validName, type Approval, type Check } from '@cg/engine-before-install';
import { gardenFetch, GARDEN } from '@cg/engine-before-install/fixtures';

const reg = createRegistry({ fetch: gardenFetch() });
let checks: Map<string, Check>;
let approvals: Approval[];
let requests: string[];
let explained: Record<string, string>;
let projectKey: string | null;
let sampleOn: boolean;
let underCap: boolean;
const deps: A.Deps = {
  compare: async (name, from, to) => { const { cur, prev } = await reg.pair(name, to, from); return analyse(cur, prev); },
  runCheck: async (name, version) => { const { cur, prev } = await reg.pair(name, version); const c = analyse(cur, prev); checks.set(`${name}@${version}`, c); return c; },
  storedCheck: async (name, version) => checks.get(`${name}@${version}`) ?? null,
  saveExplanation: async (name, version, id, text) => { explained[`${name}@${version}|${id}`] = text; },
  sampleLoaded: async () => sampleOn,
  integrityOf: async () => 'sha512-published',
  withinDailyCap: async () => underCap,
  approvals: async () => approvals,
  projectKey: async () => projectKey,
  openRequest: async (_p, name, version, reason) => { requests.push(`${name}@${version}: ${reason}`); return 'REQ-9'; },
  existingRequest: async (name, version) => requests.some((r) => r.startsWith(`${name}@${version}:`)) ? 'REQ-9' : null,
};
beforeEach(() => { checks = new Map(); approvals = []; requests = []; explained = {}; projectKey = 'REQ'; sampleOn = true; underCap = true; });
const validNameCheck = validName;

describe('check_version', () => {
  it('runs the check and gives the line and the findings as data, never a whole file', async () => {
    const r = JSON.parse(await A.checkVersion(deps, { ecosystem: 'npm', name: GARDEN, version: '2.3.1' }));
    expect(r.line).toBe('garden-utils 2.3.1: 6 things found. 5 are new since 2.3.0. A script now runs at install.');
    expect(r.findings.every((f: { text: string }) => f.text.length <= 200)).toBe(true);
    expect(r.verdict).toBe('Needs a look: 6 findings');
    expect(r.approved).toBe(false);
  });
  it.each([[{ name: '../x' }], [{ version: 'latest' }], [{ ecosystem: 'pypi' }]])('refuses %j', async (change) => {
    const r = await A.checkVersion(deps, { ecosystem: 'npm', name: GARDEN, version: '2.3.1', ...change });
    expect(r).toMatch(/^Not checked\./);
    expect(checks.size).toBe(0);
    expect(validNameCheck('../x')).toBe(false);
  });
});

describe('explain_finding', () => {
  const setup = async () => { await A.checkVersion(deps, { name: GARDEN, version: '2.3.1' }); return checks.get(`${GARDEN}@2.3.1`)!.findings.find((f) => f.rule === 'E1')!; };
  it('saves a plain explanation of one finding', async () => {
    const f = await setup();
    const r = await A.explainFinding(deps, { name: GARDEN, version: '2.3.1', findingId: f.id, text: 'scripts/setup.js, line 14, turns every environment variable into text, so keys on the machine could be sent out.' });
    expect(r).toMatch(/^Saved\./);
    expect(Object.values(explained)[0]).toContain('environment variable');
  });
  it.each([
    ['This script is safe.', '"safe"'],
    ['It also reads lib/open.js to do this.', 'lib/open.js'],
    ['Line 99 does it.', 'line 99'],
  ])('refuses "%s"', async (text, why) => {
    const f = await setup();
    const r = await A.explainFinding(deps, { name: GARDEN, version: '2.3.1', findingId: f.id, text });
    expect(r).toMatch(/^Not saved\./);
    expect(r).toContain(why);
    expect(explained).toEqual({});
  });
  it('refuses a finding that does not exist, or a version not checked', async () => {
    await setup();
    expect(await A.explainFinding(deps, { name: GARDEN, version: '2.3.1', findingId: 'Z9|x|1', text: 'x' })).toContain('no finding');
    expect(await A.explainFinding(deps, { name: GARDEN, version: '2.3.0', findingId: 'x', text: 'x' })).toContain('not been checked');
  });
});

describe('is_approved and request_approval', () => {
  it('answers from the approvals with the work item', async () => {
    approvals = [{ name: GARDEN, version: '2.3.0', fingerprint: 'f', state: 'approved', reasons: {}, approver: 'Dana', at: '2026-12-15', workItem: 'REQ-2' }];
    expect(JSON.parse(await A.isApprovedTool(deps, { name: GARDEN, version: '2.3.0' }))).toMatchObject({ approved: true, workItem: 'REQ-2' });
    expect(JSON.parse(await A.isApprovedTool(deps, { name: GARDEN, version: '2.3.1' })).approved).toBe(false);
  });
  it('opens one request, never two', async () => {
    const r = await A.requestApproval(deps, { name: GARDEN, version: '2.3.1', reason: 'The export feature needs it' });
    expect(r).toMatch(/^Saved\..*REQ-9/);
    expect(await A.requestApproval(deps, { name: GARDEN, version: '2.3.1', reason: 'again' })).toContain('already');
    expect(requests).toHaveLength(1);
  });
  it('refuses without a reason, with a bad name, or when no project is chosen', async () => {
    expect(await A.requestApproval(deps, { name: GARDEN, version: '2.3.1', reason: ' ' })).toMatch(/^Not saved\./);
    expect(await A.requestApproval(deps, { name: 'Bad Name', version: '1.0.0', reason: 'x' })).toMatch(/^Not saved\./);
    projectKey = null;
    expect(await A.requestApproval(deps, { name: GARDEN, version: '2.3.1', reason: 'x' })).toContain('project for requests');
    expect(requests).toEqual([]);
  });
});

describe('diff_versions', () => {
  it('what is new from one version to the next', async () => {
    const r = JSON.parse(await A.diffVersions(deps, { name: GARDEN, from: '2.3.0', to: '2.3.1' }));
    expect(r.from).toBe('2.3.0');
    expect(r.newFindings).toHaveLength(5);
    expect(r.wasThereBefore).toHaveLength(1);
  });
});

describe('the built in example is never fetched from the public registry', () => {
  it('with no sample loaded, nothing is asked and the answer says to load it', async () => {
    sampleOn = false;
    let asked = 0;
    const d = { ...deps, runCheck: async () => { asked++; throw new Error('fetched'); }, integrityOf: async () => { asked++; return 'x'; } };
    for (const r of [await A.checkVersion(d, { name: GARDEN, version: '2.3.1' }), await A.diffVersions(d, { name: GARDEN, to: '2.3.1' }), await A.isApprovedTool(d, { name: GARDEN, version: '2.3.0' }), await A.requestApproval(d, { name: GARDEN, version: '2.3.1', reason: 'x' })]) {
      expect(r).toContain('built in example');
    }
    expect(asked).toBe(0);
  });
  it('with the sample loaded, every answer about it says it is the built in example', async () => {
    expect(JSON.parse(await A.checkVersion(deps, { name: GARDEN, version: '2.3.1' })).about).toContain('built in example');
  });
});

describe('is_approved compares the published bytes; a daily limit per person', () => {
  const ap: Approval = { name: 'left-pad', version: '1.3.0', fingerprint: 'sha512-old', state: 'approved', reasons: {}, approver: 'Dana', at: '2026-12-15' };
  it('an approval of other bytes is not approved', async () => {
    approvals = [ap];
    const r = JSON.parse(await A.isApprovedTool(deps, { name: 'left-pad', version: '1.3.0' }));
    expect(r.approved).toBe(false);
    expect(r.why).toContain('other bytes');
  });
  it('the registry cannot be asked: said, not hidden', async () => {
    approvals = [ap];
    const r = JSON.parse(await A.isApprovedTool({ ...deps, integrityOf: async () => null }, { name: 'left-pad', version: '1.3.0' }));
    expect(r.approved).toBe(false);
    expect(r.why).toContain('could not be compared');
  });
  it('over the daily limit no check runs', async () => {
    underCap = false;
    expect(await A.checkVersion(deps, { name: 'left-pad', version: '1.3.0' })).toContain('today');
  });
});
