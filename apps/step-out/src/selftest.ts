// A self test for development deploys only (the committed manifest has no web trigger; see scripts/dev-manifest.mjs). It runs the sample
// lines, who sees what, storage kept apart per person, and the whole work item path on a temporary work item with made up account ids.
// It never touches the live keeper list or settings (made up ones are passed down), writes keys that start with "selftest-", and removes the
// work items it made and the log lines they left.
import { checkRoute, lookBack, panelLine, quarterOf, sampleCast } from '@cg/engine-step-out';
import * as jira from './jira';
import { route } from './jira';
import { handOver, loadIssue, panelFor, setIssueData } from './panel';
import { eraseDecls, getDecls, getSettings, saveDecls } from './store';
import { selftestAllowed, selftestProject } from './selftest-auth';
import { ruleAs } from './rule';
import { apply as applyRule, ruleStatusOf } from './rulesetup';
import { SAMPLE_TEMPLATE } from './sampleproject';
import { look } from './warn';
import { declareInterest, mustIStepOutAction, proposeSameName, whoCanApprove } from './actions';
import { eraseAccount, heldAccounts, logEntries, touch } from './store';
import { kvs } from '@forge/kvs';

const json = (status: number, body: unknown) => ({ statusCode: status, headers: { 'Content-Type': ['application/json'] }, body: JSON.stringify(body, null, 2) });

export async function selftest(req: any) {
  if (!selftestAllowed(req.headers, process.env.SELFTEST_KEY)) return json(403, { error: 'Not allowed' });
  const project = selftestProject((req.queryParameters?.project ?? [])[0], process.env.SELFTEST_PROJECTS);
  if (!project) return json(400, { error: 'That project is not on the list of projects a self test may use' });
  // The whole self test runs as the app in its own call chain. Nothing else on this container is switched.
  // mode=conflict: the live check of the function validator, on the project's own workflow after an admin added the validator there by hand.
  if ((req.queryParameters?.mode ?? [''])[0] === 'conflict') return jira.withApp(() => conflictCheck(project));
  // mode=enforce: the one press puts the function validator on the project's own workflow, Jira refuses with no Hand over, and the press is undone.
  if ((req.queryParameters?.mode ?? [''])[0] === 'enforce') return jira.withApp(() => enforceCheck(project));
  return jira.withApp(() => run(project));
}

/**
 * Jira is asked to move a work item to Done by the app's own account, which has declared a share in the vendor and is an approver, with no
 * Hand over and nothing written to stepout.excluded. With the validator on the workflow, Jira answers 400 with the refusal; with the vendor
 * changed to a firm nobody declared, it answers 204. The approver list is read back after each answer. Dev self test only.
 */
async function conflictCheck(project: string) {
  const steps: { step: string; ok: boolean; detail: unknown }[] = [];
  const send = (path: any, method: string, body: unknown) => jira.jira(path, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
  const myself = ((await (await jira.jira(route`/rest/api/3/myself`)).json()) as any).accountId as string;
  const had = await getDecls(myself);
  let key = '';
  try {
    await saveDecls(myself, [{ id: 'selftest-conflict', person: myself, counterparty: 'Selftest Conflict Firm', otherNames: [], kind: 'ownership', share: 12, since: '2026-01-01' }]);
    const types = ((await (await jira.jira(route`/rest/api/3/project/${project}`)).json()) as any).issueTypes as any[];
    const made = await send(route`/rest/api/3/issue`, 'POST', { fields: { project: { key: project }, issuetype: { id: types.find((t) => !t.subtask).id }, summary: 'Step Out conflict check (self test)' } });
    if (!made.ok) throw new Error(`Could not make the work item: HTTP ${made.status}`);
    key = ((await made.json()) as any).key as string;
    await send(route`/rest/api/3/issue/${key}/properties/stepout.counterparty`, 'PUT', 'Selftest Conflict Firm Ltd');
    await send(route`/rest/api/3/issue/${key}/properties/stepout.approvers`, 'PUT', [myself, 'selftest-other']);
    const done = (((await (await jira.jira(route`/rest/api/3/issue/${key}/transitions`)).json()) as any).transitions as any[]).find((t) => t.to.statusCategory.key === 'done');
    const approvers = async () => (((await (await jira.jira(route`/rest/api/3/issue/${key}/properties/stepout.approvers`)).json()) as any).value ?? []) as string[];
    const excluded = async () => (await jira.jira(route`/rest/api/3/issue/${key}/properties/stepout.excluded`)).status;
    const early = await send(route`/rest/api/3/issue/${key}/transitions`, 'POST', { transition: { id: done.id } });
    const words = await early.text();
    steps.push({ step: 'Jira refuses the conflicted approver with no Hand over', ok: early.status === 400 && words.includes('You stepped out of this decision.'), detail: { status: early.status, said: words.slice(0, 140) } });
    steps.push({ step: 'the approver list is unchanged and nothing was written to stepout.excluded', ok: (await approvers()).join(',') === `${myself},selftest-other` && (await excluded()) === 404, detail: { excludedStatus: await excluded() } });
    await send(route`/rest/api/3/issue/${key}/properties/stepout.counterparty`, 'PUT', 'A Firm Nobody Declared Ltd');
    const late = await send(route`/rest/api/3/issue/${key}/transitions`, 'POST', { transition: { id: done.id } });
    steps.push({ step: 'and lets the same approver through when the vendor is a firm nobody declared', ok: late.status === 204, detail: { status: late.status } });
  } catch (e) {
    steps.push({ step: 'the check ran', ok: false, detail: String((e as Error)?.message ?? e).slice(0, 200) });
  } finally {
    if (key) await jira.jira(route`/rest/api/3/issue/${key}?deleteSubtasks=true`, { method: 'DELETE' });
    await saveDecls(myself, had);
    if (had.length === 0) await eraseDecls(myself);
  }
  return json(200, { ok: steps.every((x) => x.ok), steps });
}

async function run(project: string) {
  const steps: { step: string; ok: boolean; detail: unknown }[] = [];
  const t0 = Date.now();
  let issueKey = '';
  const keepers = { keepers: ['selftest-keeper'] };
  try {
    const c = sampleCast();
    const lb = lookBack(c.approvals, c.declarations, quarterOf(c.today), c.rules);
    steps.push({ step: 'the look back line', ok: lb.line === '41 approvals this quarter. 3 were made by a person with a declared interest.', detail: lb.line });
    const n = c.requests[0];
    const r1 = checkRoute({ counterparty: n.counterparty, day: c.today, approvers: n.approvers, needed: n.needed, decls: c.declarations, rules: c.rules, deputies: {}, groupMembers: n.groupMembers, keepers: c.keepers, names: c.names });
    steps.push({ step: 'Northwind, as the keeper', ok: panelLine(r1, 'priya', c.keepers, c.names) === 'Dana must step out. Declared a 12% share in Northwind on 3 Mar 2026. Omar decides instead.', detail: panelLine(r1, 'priya', c.keepers, c.names) });

    await saveDecls('selftest-a', [{ id: 'd1', person: 'selftest-a', counterparty: 'Acme', otherNames: [], kind: 'ownership', share: 12, since: '2026-03-03' }]);
    steps.push({ step: 'declarations are kept apart per person', ok: (await getDecls('selftest-b')).length === 0, detail: 'another account reads 0' });

    const ptype = await jira.jira(route`/rest/api/3/project/${project}`);
    const types: any[] = ((await ptype.json()) as any).issueTypes ?? [];
    const type = types.find((t) => !t.subtask && t.name === 'Task') ?? types.find((t) => !t.subtask);
    const made = await jira.jira(route`/rest/api/3/issue`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { project: { key: project }, issuetype: { id: type.id }, summary: 'Step Out self test (made and removed by the self test)' } }) });
    if (!made.ok) throw new Error(`Could not make the temporary work item: HTTP ${made.status}`);
    issueKey = ((await made.json()) as any).key;
    await setIssueData(issueKey, { counterparty: 'Acme Ltd', approvers: ['selftest-a', 'selftest-b'], needed: 1 });

    const asA = await panelFor(issueKey, 'selftest-a', keepers);
    steps.push({ step: 'the person who must step out sees why', ok: asA.mustStepOut && /^You must step out\. You declared a 12% share in Acme on 3 Mar 2026\. Hand over: .+ will name who decides instead\.$/.test(asA.line), detail: asA.line });
    const asC = await panelFor(issueKey, 'selftest-c', keepers);
    steps.push({ step: 'someone else sees nothing before the hand over', ok: asC.line === '' && asC.valid && asC.decides.length === 0 && !asC.noted && !asC.canHandOver, detail: asC });
    const asK = await panelFor(issueKey, 'selftest-keeper', keepers);
    steps.push({ step: 'the keeper sees the reason', ok: /^selftest-a must step out\. Declared a 12% share in Acme/.test(asK.line), detail: asK.line });
    const after = await handOver(issueKey, 'selftest-a', keepers);
    const now = await loadIssue(issueKey, await getSettings());
    steps.push({ step: 'hand over: the approver is the other one, and the person who left is not shown the list', ok: now.approvers.join(',') === 'selftest-b' && after.approversHidden === true, detail: { approvers: now.approvers, line: after.line } });
    // Jira's own answer to the workflow rule's expression on this work item, for the one who left and the one who stayed.
    const asked: unknown[] = [];
    for (const id of ['selftest-a', 'selftest-b']) {
      const r = await jira.jira(route`/rest/api/3/expression/evaluate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expression: ruleAs(id), context: { issue: { key: issueKey } } }) });
      asked.push(r.ok ? ((await r.json()) as any).value : `HTTP ${r.status}`);
    }
    steps.push({ step: 'Jira runs the workflow rule on this work item: it refuses the one who stepped out and allows the other', ok: asked[0] === false && asked[1] === true, detail: { steppedOut: asked[0], stayed: asked[1] } });
    const asC2 = await panelFor(issueKey, 'selftest-c', keepers);
    steps.push({ step: 'after a person\'s hand over others see only that an approver stepped out', ok: asC2.line === 'An approver stepped out. The person who decides is set by the register keeper.', detail: asC2.line });
    // The actions, as the app, with made up account ids (the self test is not a person; the keeper list is not touched).
    const ctx = (id: string) => ({ principal: { accountId: id } });
    const must = JSON.parse(await mustIStepOutAction({ counterparty: 'Acme Ltd' }, ctx('selftest-a')));
    steps.push({ step: 'must-i-step-out answers for the caller', ok: must.mustStepOut === true && must.because === 'You declared a 12% share in Acme on 3 Mar 2026.', detail: must.because });
    const refusedKind = await declareInterest({ counterparty: 'Acme', kind: 'friend', since: '2026-03-03' }, ctx('selftest-x'));
    steps.push({ step: 'declare-interest refuses a kind that is not one of the six, and saves nothing', ok: /^Not saved\./.test(refusedKind) && (await getDecls('selftest-x')).length === 0, detail: refusedKind });
    const notKeeper = await proposeSameName({ nameA: 'Harbour Catering', nameB: 'Harbor Catering Inc.' }, ctx('selftest-x'));
    steps.push({ step: 'propose-same-name refuses a person who is not the keeper', ok: /^Not saved\. Only the keeper/.test(notKeeper), detail: notKeeper });
    const noOracle = JSON.parse(await whoCanApprove({ issueKey }, ctx('selftest-c')));
    steps.push({ step: 'who-can-approve gives a person who is not affected only the one allowed line', ok: noOracle.line === 'An approver stepped out. The person who decides is set by the register keeper.', detail: noOracle.line });
    const comments = await jira.jira(route`/rest/api/3/issue/${issueKey}/comment`);
    const body = JSON.stringify(await comments.json());
    steps.push({ step: 'the note names no reason', ok: body.includes('An approver stepped out.') && !/12%|share|Acme/.test(body), detail: 'comment checked' });
    // The stored accounts, inside Forge: the key query and the erase.
    await touch('selftest-q');
    const heldBefore = (await heldAccounts()).map((a) => a.id);
    await eraseAccount('selftest-q');
    const heldAfter = (await heldAccounts()).map((a) => a.id);
    steps.push({ step: 'the account is in the report while data is stored, and gone after the erase', ok: heldBefore.includes('selftest-q') && !heldAfter.includes('selftest-q'), detail: { before: heldBefore.length, after: heldAfter.length } });
    // The keeper's choice "hand over by itself", on a second work item: the same code the work item's own event leads to, with the
    // setting turned on for this call only. The site's settings are not touched.
    const two = await jira.jira(route`/rest/api/3/issue`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { project: { key: project }, issuetype: { id: type.id }, summary: 'Step Out self test (made and removed by the self test)' } }) });
    if (!two.ok) throw new Error(`Could not make the second work item: HTTP ${two.status}`);
    const second = ((await two.json()) as any).key as string;
    try {
      await setIssueData(second, { counterparty: 'Acme Ltd', approvers: ['selftest-a', 'selftest-b'], needed: 1 });
      const began = new Date().toISOString();
      await look(second, { ...(await getSettings()), autoExclude: true });
      const moved = await loadIssue(second, await getSettings());
      const kept = await jira.jira(route`/rest/api/3/issue/${second}/properties/stepout.excluded`);
      const logged = (await logEntries(began)).filter((e) => e.key === second);
      const note = JSON.stringify(await (await jira.jira(route`/rest/api/3/issue/${second}/comment`)).json());
      steps.push({
        step: 'hand over by itself, with no click: the approver with the interest is taken off, kept out, noted and logged',
        ok: moved.approvers.join(',') === 'selftest-b' && kept.ok && ((await kept.json()) as any).value.join(',') === 'selftest-a' && logged[0]?.how === 'automatic' && note.includes('An approver stepped out.'),
        detail: { approvers: moved.approvers, logged: logged.map((e) => e.how) },
      });
      for (const e of logged) await kvs.delete(`log:${e.at}:${e.key}`);
    } finally {
      await eraseAccount('selftest-b');
      await jira.jira(route`/rest/api/3/issue/${second}?deleteSubtasks=true`, { method: 'DELETE' });
    }
    // "Add the rule" on a temporary project of its own, then Jira is asked to move a work item the app itself stepped out of.
    const send = (path: any, method: string, body: unknown) => jira.jira(path, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
    const myself = ((await (await jira.jira(route`/rest/api/3/myself`)).json()) as any).accountId as string;
    const lead = ((await (await jira.jira(route`/rest/api/3/project/${project}?expand=lead`)).json()) as any).lead.accountId;
    const temp = await send(route`/rest/api/3/project`, 'POST', { key: 'STOCHK', name: 'Step Out self test', description: 'Made and removed by the self test.', projectTypeKey: 'business', projectTemplateKey: SAMPLE_TEMPLATE, leadAccountId: lead, assigneeType: 'PROJECT_LEAD' });
    if (!temp.ok) throw new Error(`Could not make the temporary project: HTTP ${temp.status}`);
    try {
      const said = await applyRule('STOCHK', true);
      steps.push({ step: 'one press puts the rule on the new project\u2019s own workflow', ok: said.ok, detail: said.message });
      const types = ((await (await jira.jira(route`/rest/api/3/project/STOCHK`)).json()) as any).issueTypes as any[];
      const made2 = ((await (await send(route`/rest/api/3/issue`, 'POST', { fields: { project: { key: 'STOCHK' }, issuetype: { id: types.find((t) => !t.subtask).id }, summary: 'try the rule' } })).json()) as any).key as string;
      const done = (((await (await jira.jira(route`/rest/api/3/issue/${made2}/transitions`)).json()) as any).transitions as any[]).find((t) => t.to.statusCategory.key === 'done');
      await send(route`/rest/api/3/issue/${made2}/properties/stepout.excluded`, 'PUT', [myself]);
      const early = await send(route`/rest/api/3/issue/${made2}/transitions`, 'POST', { transition: { id: done.id } });
      const words = await early.text();
      steps.push({ step: 'Jira refuses the move into Done to the one who stepped out', ok: early.status === 400 && words.includes('You stepped out of this decision.'), detail: { status: early.status, said: words.slice(0, 120) } });
      await send(route`/rest/api/3/issue/${made2}/properties/stepout.excluded`, 'PUT', ['selftest-someone-else']);
      const late = await send(route`/rest/api/3/issue/${made2}/transitions`, 'POST', { transition: { id: done.id } });
      steps.push({ step: 'and lets the same move through when it was somebody else who stepped out', ok: late.status === 204, detail: { status: late.status } });
    } finally {
      await jira.jira(route`/rest/api/3/project/STOCHK?enableUndo=false`, { method: 'DELETE' });
      steps.push({ step: 'the temporary project is removed', ok: (await jira.jira(route`/rest/api/3/project/STOCHK`)).status === 404, detail: 'STOCHK' });
    }
  } catch (e: any) {
    steps.push({ step: 'error', ok: false, detail: String(e?.message ?? e).slice(0, 300) });
  } finally {
    if (issueKey) {
      await jira.jira(route`/rest/api/3/issue/${issueKey}?deleteSubtasks=true`, { method: 'DELETE' });
      steps.push({ step: 'the temporary work item is removed', ok: true, detail: issueKey });
    }
    await eraseDecls('selftest-a');
  }
  return json(200, { ok: steps.every((s) => s.ok), ms: Date.now() - t0, steps });
}

/**
 * The whole path of the one press, live: the project is not enforced, the press adds both rules, the project reads as enforced, Jira
 * refuses a conflicted approver who never pressed Hand over (400) and lets the same person through on a firm nobody declared (204), and
 * taking the rule off puts the project back as it was. It only runs on a project that was not enforced, so a validator added by hand is never taken off.
 */
async function enforceCheck(project: string) {
  const steps: { step: string; ok: boolean; detail: unknown }[] = [];
  const before = await ruleStatusOf(project);
  steps.push({ step: 'the project is not enforced before the press', ok: before.enforced === false, detail: before });
  if (before.enforced !== false) return json(200, { ok: false, steps });
  try {
    const added = await applyRule(project, true);
    steps.push({ step: 'the press adds the rule', ok: added.ok, detail: added.message });
    const after = await ruleStatusOf(project);
    steps.push({ step: 'the project reads as enforced', ok: after.enforced === true, detail: after });
    const live = JSON.parse((await conflictCheck(project)).body);
    steps.push({ step: 'Jira refuses with no Hand over (400), and lets a firm nobody declared through (204)', ok: live.ok === true, detail: live.steps });
  } finally {
    const off = await applyRule(project, false);
    const end = await ruleStatusOf(project);
    steps.push({ step: 'taking the rule off puts the project back', ok: off.ok && end.enforced === false, detail: { off: off.message, status: end } });
  }
  return json(200, { ok: steps.every((s) => s.ok), steps });
}
