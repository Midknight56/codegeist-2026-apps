// Behaviour held here: compare and approval.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Approval, Check } from '@cg/engine-before-install';
import * as A from '../server/rovo';

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
const manifest = fs.readFileSync(path.join(__dirname, '..', 'manifest.yml'), 'utf8');
const part = (from: string, to: string) => app.slice(app.indexOf(from), app.indexOf(to));
const check = (previousVersion: string): Check => ({ name: 'left-pad', version: '1.3.0', previousVersion, noPrevious: false, fingerprint: 'f', findings: [], counts: { found: 0, newFound: 0, info: 0 }, verdict: { level: 'none', words: '' }, line: 'l', notes: [] });
const approval: Approval = { name: 'left-pad', version: '1.3.0', fingerprint: 'sha512-x', state: 'approved', reasons: {}, approver: 'Dana', at: '2026-12-07' };
const deps = (o: Partial<A.Deps>): A.Deps => ({
  runCheck: async () => check('1.2.0'), compare: async (_n, from) => check(from), storedCheck: async () => null, saveExplanation: async () => {}, approvals: async () => [approval],
  projectKey: async () => null, existingRequest: async () => null, openRequest: async () => '', sampleLoaded: async () => false, integrityOf: async () => 'sha512-x', withinDailyCap: async () => true, ...o,
});

describe('diff_versions compares the two versions that were asked', () => {
  it('uses the "from" version', async () => {
    const seen: string[] = [];
    const r = JSON.parse(await A.diffVersions(deps({ compare: async (_n, from, to) => { seen.push(`${from} ${to}`); return check(from); } }), { name: 'left-pad', from: '1.0.0', to: '1.3.0' }));
    expect(seen).toEqual(['1.0.0 1.3.0']);
    expect(r.from).toBe('1.0.0');
  });
  it('and the one before when no "from" is given', async () => {
    expect(JSON.parse(await A.diffVersions(deps({}), { name: 'left-pad', to: '1.3.0' })).from).toBe('1.2.0');
  });
  it('refuses a "from" that is not a version', async () => {
    expect(await A.diffVersions(deps({}), { name: 'left-pad', from: 'latest', to: '1.3.0' })).toContain('is not a version');
  });
});

describe('is_approved says no when the published bytes cannot be compared', () => {
  it('is not approved while the registry does not answer', async () => {
    const r = JSON.parse(await A.isApprovedTool(deps({ integrityOf: async () => null }), { name: 'left-pad', version: '1.3.0' }));
    expect(r.approved).toBe(false);
    expect(r.why).toContain('could not be compared');
  });
  it('is approved when they match', async () => {
    expect(JSON.parse(await A.isApprovedTool(deps({}), { name: 'left-pad', version: '1.3.0' })).approved).toBe(true);
  });
});

describe('the screens', () => {
  it('"Check a package" on the first screen keeps the project and opens the Check tab', () => {
    expect(app).toContain("setTab('check'); }}");
    expect(part('function FirstRun(', 'function Requests(')).toContain('onOwn(key)');
  });
  it('shows the approval boxes only to a person who may approve, and holds the buttons while saving', () => {
    const d = part('function Diff(', 'function Approved(');
    expect(d).toContain('state.canApprove');
    expect(d).toContain('disabled={saving');
  });
  it('opens a package from the lock file report, and work items from the requests', () => {
    expect(part('function Lockfile(', 'function SettingsView(')).toContain('onPick(');
    expect(part('function Requests(', 'function CheckScreen(')).toContain('openPath(');
  });
  it('does not call a package.json with nothing allowed "approved"', () => {
    const l = part('function Lockfile(', 'function SettingsView(');
    expect(l).toContain('allows no install script');
  });
  it('gives the finding its id to copy, and a backdrop', () => {
    const d = part('function Diff(', 'function Approved(');
    expect(d).toContain('Copy the finding id');
    expect(d).toContain('className="scrim"');
  });
  it('has no button called Retry that only reloads', () => {
    expect(app).not.toContain('>Retry<');
  });
  it('has a panel on the request work item', () => {
    expect(manifest).toContain('jira:issuePanel:');
    expect(app).toContain('function IssuePanel(');
  });
});

describe('the Presentation view is each browser\'s own', () => {
  it('is kept in the browser, not saved for everyone', () => {
    expect(app).toContain('rememberView(');
    expect(app).toContain('presentation: undefined');
  });
});

describe('a decision that was made is not asked again by itself', () => {
  it('hides the boxes after a refusal until the person asks to decide again', () => {
    const d = part('function Diff(', 'function Approved(');
    expect(d).toContain('Decide again');
    expect(d).toContain('refused && !again');
  });
  it('offers no request for a blocked version', () => {
    expect(part('function Diff(', 'function Approved(')).toContain("check.verdict.level !== 'blocked' && !approved && <RequestLine");
  });
});
