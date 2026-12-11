// In the project the app makes, the rule "documents are complete" is on the step to Done from the start. No admin has to add it.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { guarded, ruleAri } from '../src/workflow';

const ARI = 'ari:cloud:ecosystem::extension/40bdbd0b-76cb-4257-86ca-16d2a64cc425/c8d1ddbf-cb52-4153-ac21-4401d518b6c1/static/iggo-documents-complete';

/** As Jira answered for a new service project (8 December 2026), cut to what is used. */
const answer = (name = 'IGO: Simple ESM workflow for Jira Service Management') => ({
  statuses: [
    { id: '1', statusReference: '1', name: 'To Do', statusCategory: 'TODO' },
    { id: '3', statusReference: '3', name: 'In Progress', statusCategory: 'IN_PROGRESS' },
    { id: '10002', statusReference: '10002', name: 'Done', statusCategory: 'DONE' },
  ],
  workflows: [{
    id: 'w-1', name, description: '', version: { id: 'v-1', versionNumber: 0 }, statuses: [{ statusReference: '1' }, { statusReference: '3' }, { statusReference: '10002' }],
    transitions: [
      { id: '11', name: 'Start', type: 'DIRECTED', toStatusReference: '3', validators: [] },
      { id: '121', name: 'Resolved', type: 'DIRECTED', toStatusReference: '10002', validators: [], transitionScreen: { ruleKey: 'system:transition-screen' } },
    ],
  }],
});

describe('the rule on the sample project\'s workflow', () => {
  it('names this install of the app, from its own ids', () => {
    expect(ruleAri('40bdbd0b-76cb-4257-86ca-16d2a64cc425', 'c8d1ddbf-cb52-4153-ac21-4401d518b6c1')).toBe(ARI);
    expect(ruleAri('', 'c8d1ddbf-cb52-4153-ac21-4401d518b6c1')).toBeNull();
  });
  it('goes on every step into Done and on no other, and keeps the rest of the step', () => {
    const body = guarded(answer(), 'IGO', ARI, () => 'new-id')!;
    const [start, done] = body.workflows[0].transitions;
    expect(start.validators).toEqual([]);
    expect(done.validators).toEqual([{ ruleKey: 'forge:expression-validator', parameters: { key: ARI, config: '', id: 'new-id', disabled: 'false' } }]);
    expect(done.transitionScreen).toBeTruthy();
    expect(body.workflows[0].version).toEqual({ id: 'v-1', versionNumber: 0 });
    expect(body.statuses).toHaveLength(3);
  });
  it('is not added twice', () => {
    const once = guarded(answer(), 'IGO', ARI, () => 'a')!;
    expect(guarded({ statuses: once.statuses, workflows: once.workflows }, 'IGO', ARI, () => 'b')).toBeNull();
  });
  it('never touches a workflow that was not made for this project', () => {
    expect(guarded(answer('Jira Service Management default workflow'), 'IGO', ARI, () => 'a')).toBeNull();
    expect(guarded(answer('IGOR: Simple workflow'), 'IGO', ARI, () => 'a')).toBeNull();
  });
});

describe('only for the project the app made', () => {
  it('says on the sample request that Jira now holds it', () => {
    expect(readFileSync(new URL('../static/ui/src/Panel.tsx', import.meta.url), 'utf8')).toContain('state.ruleOn');
  });
  const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  it('the make-a-project path adds it; loading into your own project does not', () => {
    const resolvers = src('resolvers.ts');
    expect(resolvers.split("define('createSampleProject'")[1].split('resolver.define(')[0]).toContain('guardSample(');
    expect(resolvers.split("define('loadSample'")[1].split('resolver.define(')[0]).not.toContain('guardSample(');
  });
});

describe('one press by a site admin, in any project', () => {
  const src = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const resolvers = src('src/resolvers.ts');
  it('the resolver asks whether the person is a site admin, from the request context', () => {
    const body = resolvers.split("define('addWorkflowRule'")[1].split('resolver.define(')[0];
    expect(body).toContain("jira.isSiteAdmin(String(req.context?.accountId ?? ''))");
    expect(body).toContain('guardProject(');
  });
  it('the panel shows the button only to an admin where the rule is not on', () => {
    const panel = src('static/ui/src/Panel.tsx');
    expect(panel).toContain('state.canAddRule && !state.ruleOn && !state.completed');
    expect(panel).toContain('Add the workflow rule');
    expect(resolvers).toContain('{ ...state, canAddRule: true }');
  });
  it('a shared workflow is left alone and the answer says how to add the rule by hand', () => {
    const svc = src('src/service.ts');
    expect(svc).toContain('uses a workflow that other projects share, so the app leaves it alone');
    expect(svc).toContain('Rules, Add rule, Validator');
    expect(guarded(answer('Software Simplified Workflow for Project IGO'), 'IGO', ARI, () => 'a')).toBeNull();
  });
});

describe('a workflow is ours when only this project uses it, whatever its name says', () => {
  it('a project whose key was changed still has workflows named for the old key, and the rule goes on them', () => {
    const body = guarded(answer('LGSD: Jira Service Management default workflow'), 'CLSD', ARI, () => 'a', (w: any) => w.name.startsWith('LGSD:'))!;
    expect(body.workflows[0].transitions[1].validators).toHaveLength(1);
  });
  it('a workflow other projects use is left alone even when its name starts with this key', () => {
    expect(guarded(answer('IGO: Simple ESM workflow for Jira Service Management'), 'IGO', ARI, () => 'a', () => false)).toBeNull();
  });
  it('with no test given, the name decides as before', () => {
    expect(guarded(answer('IGO: x'), 'IGO', ARI, () => 'a')).not.toBeNull();
    expect(guarded(answer('LGSD: x'), 'CLSD', ARI, () => 'a')).toBeNull();
  });
});

describe('the one press asks Jira which projects use a workflow', () => {
  const src = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  it('reads the projects of each workflow, and keeps only those used by this project alone', () => {
    const j = src('src/jira.ts');
    for (const path of ['/rest/api/3/workflowscheme?startAt=', '/rest/api/3/project/search?startAt=', '/rest/api/3/workflowscheme/project?']) expect(j).toContain(path);
    const svc = src('src/service.ts');
    expect(svc.split('export async function guardProject')[1]).toContain('usedByThisProjectAlone');
  });
});

describe('the admin line is one folded line, and goes when dismissed', () => {
  const panel = readFileSync(new URL('../static/ui/src/Panel.tsx', import.meta.url), 'utf8');
  it('is a closed details element with a "Not now" button', () => {
    expect(panel).toContain('<details className="adminrule" data-testid="add-rule" open>');
    expect(panel).toContain('Admin: make the workflow wait for the documents');
    expect(panel).toContain('!ruleDismissed');
    expect(panel).toContain('>Not now</button>');
  });
  it('the answer after the press can be dismissed, and "the workflow holds this" is one quiet line', () => {
    expect(panel).toContain('>Dismiss</button>');
    expect(panel).toContain('<div className="small muted">The workflow holds this too: Resolved is refused until the documents are complete.</div>');
  });
});

describe('the panel keeps the admin line below the cards, and shows each file once in "For you to know"', () => {
  const panel = readFileSync(new URL('../static/ui/src/Panel.tsx', import.meta.url), 'utf8');
  it('puts the admin disclosure after the cards and before the message', () => {
    expect(panel.indexOf('<div className="slots" data-testid="slots">')).toBeLessThan(panel.indexOf('<details className="adminrule"'));
    expect(panel.indexOf('<details className="adminrule"')).toBeLessThan(panel.indexOf('<h2>Message to the customer</h2>'));
  });
  it('has one row for each file, with its signs joined', () => {
    expect(panel).toContain("r.files.filter((f) => f.infos.length > 0).map((f) => <tr key={f.name}>");
    expect(panel).toContain('[...new Set(f.infos)]');
  });
});
