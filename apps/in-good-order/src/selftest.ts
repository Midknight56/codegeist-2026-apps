// A web trigger that runs the whole path inside Forge as the app: make the sample request, test it, add the clean copies,
// complete it, remove it. It exists so we can prove the functions answer inside Forge without a
// browser session. It is protected by a secret (the Forge variable SELFTEST_KEY) and is removed before the submit.
import * as jira from './jira';
import apiNs, { route } from '@forge/api';
import { clearSampleProject, setSampleProject } from './store';
import { guardProject, guardSample, SERVICE_TEMPLATE } from './service';
import { selftestAllowed, selftestProject } from './selftest-auth';
import { addCleanCopies, loadSample, markComplete, readState, removeSample, runTests, REPORT_PROP } from './service';
import { documentsStatus, proposeSlots, resendMessage, saveCustomerMessage, testAttachment, whatIsMissing } from './actions';
import { addSampleKey } from './store';
import { SAMPLE_FILES } from './sample-pack.generated';

const json = (status: number, body: unknown) => ({
  statusCode: status,
  headers: { 'Content-Type': ['application/json'] },
  body: JSON.stringify(body, null, 2),
});

export async function selftest(req: any) {
  // Secret from an encrypted variable and a header, compared in constant time. Dev deploys only: the manifest of a production deploy has no self test.
  if (!selftestAllowed(req.headers, process.env.SELFTEST_KEY)) return json(403, { error: 'Not allowed' });
  const project = selftestProject((req.queryParameters?.project ?? [])[0], process.env.SELFTEST_PROJECTS);
  if (!project) return json(400, { error: 'That project is not on the list of projects a self test may use' });
  const mode = (req.queryParameters?.mode ?? ['run'])[0];
  // The whole self test runs as the app in its own call chain. Nothing else on this container is switched.
  return jira.withApp(async () => {
    if (mode === 'arrival') return arrival(project);
    if (mode === 'check') return check((req.queryParameters?.issue ?? [''])[0], (req.queryParameters?.remove ?? ['0'])[0] === '1');
    if (mode === 'actions') return actions(project);
    if (mode === 'seen') return seenBeforeRun(project);
    if (mode === 'rule') return ruleRun(project);
    if (mode === 'press') return pressRun(project);
    if (mode === 'meter') return meterRead(false);
    if (mode === 'meter-reset') return meterRead(true);
    return fullRun(project);
  });
}

async function fullRun(project: string) {
  const steps: { step: string; ok: boolean; detail: unknown }[] = [];
  const t0 = Date.now();
  let issueKey = '';
  try {
    const first = await loadSample(project);
    issueKey = first.issueKey;
    steps.push({ step: 'load the sample and test it', ok: first.summaryLine === '6 documents needed. 3 pass. Page 2 is blank. One file is locked. One photo is too blurred.', detail: { key: issueKey, requestType: first.requestType, summary: first.summaryLine, ms: Date.now() - t0 } });
    steps.push({ step: 'saved again sign', ok: !!first.report?.files.find((f) => f.name === 'address-proof.pdf')?.infos.includes('Saved again 2 days after it was made (last tool: Photo Editor 9)'), detail: first.report?.files.find((f) => f.name === 'address-proof.pdf')?.infos });
    let refused = '';
    try {
      await markComplete(issueKey, 'selftest');
    } catch (e: any) {
      refused = String(e.message);
    }
    steps.push({ step: 'the lock refuses', ok: refused === '3 required documents do not pass', detail: refused });
    const again = await runTests(issueKey);
    steps.push({ step: 'test again', ok: again.summaryLine === first.summaryLine, detail: again.summaryLine });
    const fixed = await addCleanCopies(issueKey);
    steps.push({ step: 'clean copies turn it green', ok: fixed.summaryLine === '6 documents needed. 6 pass.', detail: fixed.summaryLine });
    const done = await markComplete(issueKey, 'selftest');
    steps.push({ step: 'documents complete', ok: !!done.completed, detail: done.completed });
    const state = await readState(issueKey);
    steps.push({ step: 'state reads', ok: !!state.report, detail: { files: state.attachments.length, fairUse: state.fairUse } });
  } catch (e: any) {
    steps.push({ step: 'error', ok: false, detail: String(e?.message ?? e).slice(0, 300) });
  } finally {
    if (issueKey) {
      try {
        const removed = await removeSample(issueKey);
        steps.push({ step: 'remove the sample', ok: removed.message === 'Removed 1 request and 9 files. Nothing else was touched.', detail: removed.message });
      } catch (e: any) {
        steps.push({ step: 'remove the sample', ok: false, detail: String(e?.message ?? e) });
      }
    }
  }
  return json(200, { ok: steps.every((s) => s.ok), ms: Date.now() - t0, steps });
}

/** Makes the sample request and attaches the six files, but does not run the tests. The trigger and the consumer have to do that. */
async function arrival(project: string) {
  {
    const made = await jira.createRequestIssue(project, 'Open a business account (Harlow Mutual)');
    await addSampleKey(made.key);
    await jira.setProperty(made.key, 'cg.sample', { app: 'in-good-order', loadedAt: new Date().toISOString(), requestType: made.requestType });
    for (const f of SAMPLE_FILES) await jira.attachFile(made.key, f.name, new Uint8Array(Buffer.from(f.base64, 'base64')), f.name.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
    return json(200, { key: made.key, files: SAMPLE_FILES.length, note: 'Tests were not run here. Read it again with mode=check after about 40 seconds.' });
  }
}

async function check(key: string, remove: boolean) {
  {
    const stored: any = await jira.getProperty(key, REPORT_PROP);
    const out: any = { key, tested: !!stored, testedAt: stored?.testedAt ?? null, ms: stored?.ms ?? null };
    if (stored) {
      const { summaryLine } = await import('@cg/engine-in-good-order');
      out.summary = summaryLine(stored.report);
    }
    if (remove) out.removed = (await removeSample(key)).message;
    return json(200, out);
  }
}

/** Calls every Rovo action as the app on a fresh sample request, with the refusals. */
async function actions(project: string) {
  const steps: { step: string; ok: boolean; detail: unknown }[] = [];
  const ctx = { principal: { accountId: 'selftest' } };
  let key = '';
  try {
    const first = await loadSample(project);
    key = first.issueKey;
    const status = JSON.parse(await documentsStatus({ issueKey: key }));
    steps.push({ step: 'documents-status', ok: status.summary === first.summaryLine && status.documents.length === 6 && status.locked === '3 required documents do not pass', detail: { summary: status.summary, handTo: status.handTo, couldNotRead: status.handToNote } });
    steps.push({ step: 'hand to has a value (graph or the project lead)', ok: typeof status.handTo === 'string' && status.handTo.length > 0, detail: { handTo: status.handTo, couldNotRead: status.handToNote } });
    const missing = JSON.parse(await whatIsMissing({ issueKey: key }));
    steps.push({ step: 'what-is-missing', ok: missing.missing.length === 3, detail: missing.missing });
    const msg = JSON.parse(await resendMessage({ issueKey: key }));
    steps.push({ step: 'resend-message', ok: /bank-letter\.pdf: page 2 is blank/.test(msg.message) && /contract\.pdf: locked/.test(msg.message), detail: msg.message });
    const good = 'Hi! Could you resend three things? bank-letter.pdf has an empty page 2. contract.pdf is locked with a password. id-front.jpg is blurred. Thanks!';
    const saved = await saveCustomerMessage({ issueKey: key, text: good }, ctx);
    steps.push({ step: 'save-customer-message keeps a good reword', ok: saved.startsWith('Saved.'), detail: saved });
    const dropped = await saveCustomerMessage({ issueKey: key, text: 'Please resend bank-letter.pdf (page 2 is blank) and contract.pdf (locked).' }, ctx);
    steps.push({ step: 'it refuses a reword that drops a failing file', ok: dropped.startsWith('Not saved.') && dropped.includes('id-front.jpg') && dropped.endsWith('The template message is kept.'), detail: dropped });
    const fine = await saveCustomerMessage({ issueKey: key, text: 'Everything looks fine! bank-letter.pdf, contract.pdf and id-front.jpg all arrived. Thanks.' }, ctx);
    steps.push({ step: 'it refuses "everything is fine"', ok: fine.startsWith('Not saved.'), detail: fine });
    const invented = await saveCustomerMessage({ issueKey: key, text: 'bank-letter.pdf page 2 is blank. contract.pdf is locked. id-front.jpg is blurred. passport.pdf is too small.' }, ctx);
    steps.push({ step: 'it refuses a file the tests did not find', ok: invented.startsWith('Not saved.'), detail: invented });
    const after = await readState(key);
    steps.push({ step: 'the panel state holds the reworded message', ok: after.reworded?.text === good, detail: after.reworded?.text?.slice(0, 60) });
    const attId = after.attachments.find((a) => a.fileName === 'contract.pdf')!.id;
    const raw = await testAttachment({ attachmentId: attId });
    // A refusal is words, not data: show them as the failed step's detail.
    const one = raw.startsWith('{') ? JSON.parse(raw) : { file: '', tests: [{ test: 'answer', result: 'refused', why: raw }] };
    steps.push({ step: 'test-attachment', ok: one.file === 'contract.pdf' && one.verdict === 'fail', detail: one.tests?.filter((t: any) => t.result !== 'pass').map((t: any) => `${t.test} ${t.why}`) });
    const noKey = await documentsStatus({});
    steps.push({ step: 'an action with no request says so', ok: noKey.startsWith('Could not answer.'), detail: noKey });
    // The permission to see a project is checked as a person. The self test is the app, so the action must refuse it.
    const prop = await proposeSlots({ projectKey: project, slotsJson: JSON.stringify([{ name: 'Passport', required: true, kinds: ['image', 'pdf'], keywords: ['passport'] }]) }, ctx);
    steps.push({ step: 'propose-slots checks the project as a person (refuses the app)', ok: prop.startsWith('Not saved. You may not see project'), detail: prop });
  } catch (e: any) {
    steps.push({ step: 'error', ok: false, detail: String(e?.message ?? e).slice(0, 300) });
  } finally {
    if (key) {
      try {
        steps.push({ step: 'remove the sample', ok: true, detail: (await removeSample(key)).message });
      } catch (e: any) {
        steps.push({ step: 'remove the sample', ok: false, detail: String(e?.message ?? e) });
      }
    }
  }
  return json(200, { ok: steps.every((x) => x.ok), steps });
}

/** Plan item 7 inside Forge: two requests with the same files, raised by the same account; the second names the first, then both go. */
async function seenBeforeRun(project: string) {
  const steps: { step: string; ok: boolean; detail: unknown }[] = [];
  const made: string[] = [];
  try {
    made.push((await loadSample(project)).issueKey);
    let second = await loadSample(project);
    made.push(second.issueKey);
    // The search runs a little behind a new request.
    if (second.seenBefore.length === 0) {
      await new Promise((r) => setTimeout(r, 15000));
      second = await runTests(second.issueKey);
    }
    steps.push({ step: 'the second request names the files of the first', ok: second.seenBefore.length === 6 && second.seenBefore.every((x) => x.key === made[0]), detail: second.seenBefore.map((x) => `${x.file} on ${x.key}`) });
  } catch (e: any) {
    steps.push({ step: 'ran', ok: false, detail: String(e?.message ?? e) });
  } finally {
    for (const key of made) await removeSample(key).catch(() => {});
  }
  return json(200, { ok: steps.every((x) => x.ok), steps });
}

/** The rule on a new project's workflow, tried on a temporary project that is removed again. Led by the lead of the self test project. */
async function ruleRun(project: string) {
  const api: typeof apiNs = (apiNs as any).default ?? apiNs;
  const steps: { step: string; ok: boolean; detail: unknown }[] = [];
  const ask = async (path: any, init?: any) => { const r = await api.asApp().requestJira(path, init); return { status: r.status, body: await r.text() }; };
  const send = (path: any, body: unknown) => ask(path, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
  let made: { key: string; id: string } | null = null;
  try {
    const lead = JSON.parse((await ask(route`/rest/api/3/project/${project}?expand=lead`)).body).lead.accountId;
    made = await jira.createProject({ key: 'IGOCHK', name: 'In Good Order self test', description: 'Made and removed by the self test.', projectTypeKey: 'service_desk', projectTemplateKey: SERVICE_TEMPLATE, leadAccountId: lead });
    await setSampleProject({ key: made.key, id: made.id, at: new Date().toISOString() });
    const state = await loadSample(made.key);
    steps.push({ step: "the rule goes on the new project's own workflow", ok: await guardSample(state.issueKey), detail: state.requestType });
    const moves = async () => JSON.parse((await ask(route`/rest/api/3/issue/${state.issueKey}/transitions`)).body).transitions as any[];
    const start = (await moves()).find((t) => t.to.statusCategory.key === 'indeterminate');
    if (start) await send(route`/rest/api/3/issue/${state.issueKey}/transitions`, { transition: { id: start.id } });
    const done = (await moves()).find((t) => t.to.statusCategory.key === 'done');
    if (!done) throw new Error('No step into Done');
    const early = await send(route`/rest/api/3/issue/${state.issueKey}/transitions`, { transition: { id: done.id } });
    steps.push({ step: 'with documents failing, Jira refuses the step into Done', ok: early.status === 400 && early.body.includes('The documents are not complete.'), detail: { status: early.status, said: early.body.slice(0, 120) } });
    await addCleanCopies(state.issueKey);
    await markComplete(state.issueKey, 'selftest');
    const late = await send(route`/rest/api/3/issue/${state.issueKey}/transitions`, { transition: { id: done.id } });
    steps.push({ step: 'once complete, the same step goes through', ok: late.status === 204, detail: { status: late.status } });
  } catch (e: any) {
    steps.push({ step: 'error', ok: false, detail: String(e?.message ?? e).slice(0, 300) });
  } finally {
    if (made) {
      await jira.deleteProject(made.key).catch(() => undefined);
      await clearSampleProject();
      steps.push({ step: 'the temporary project is removed', ok: (await ask(route`/rest/api/3/project/${made.key}`)).status === 404, detail: made.key });
    }
  }
  return json(200, { ok: steps.every((s) => s.ok), steps });
}

/**
 * The fair use count of this install, and (mode=meter-reset) a reset of this month's count to zero. Only on a development deploy, behind the
 * same secret as the rest of the self test: a judge's install has no way to reach it.
 */
async function meterRead(reset: boolean) {
  // Loaded here so the self test file reads no storage until this mode is asked for.
  const { meter } = await import('./store');
  const { kvs } = await import('@forge/kvs');
  const { monthKey } = await import('@cg/kit');
  const before = await meter.check();
  if (reset) {
    const month = monthKey(new Date());
    await kvs.set(`meter:${month}:gbSeconds`, 0);
    await kvs.set(`meter:${month}:runs`, 0);
  }
  const after = reset ? await meter.check() : before;
  return json(200, { ok: true, month: before.month, before: { usedRuns: before.usedRuns, usedGbSeconds: before.usedGbSeconds, ok: before.ok }, reset, after: { usedRuns: after.usedRuns, usedGbSeconds: after.usedGbSeconds, ok: after.ok }, caps: before.caps });
}

/**
 * The admin's press, live, on a project that already exists (not one the app made): "Add the workflow rule" runs the real code path
 * (guardProject) on a temporary work item, the rule is read back from Jira's own workflow, Jira refuses the step into Done while a
 * document fails, and then the rule and the work item are taken away again so the next person can press it themselves.
 */
async function pressRun(project: string) {
  const { ruleAri } = await import('./workflow');
  const { getAppContext } = await import('@forge/api');
  const { kvs } = await import('@forge/kvs');
  const api: typeof apiNs = (apiNs as any).default ?? apiNs;
  const steps: { step: string; ok: boolean; detail: unknown }[] = [];
  const ask = async (path: any, init?: any) => { const r = await api.asApp().requestJira(path, init); return { status: r.status, body: await r.text() }; };
  const send = (path: any, method: string, body: unknown) => ask(path, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
  const app = getAppContext();
  const ari = ruleAri(app.appAri.appId, app.environmentAri.environmentId)!;
  const types = JSON.parse((await ask(route`/rest/api/3/project/${project}`)).body).issueTypes as any[];
  const type = types.find((t) => !t.subtask);
  const made = JSON.parse((await send(route`/rest/api/3/issue`, 'POST', { fields: { project: { key: project }, issuetype: { id: type.id }, summary: 'In Good Order press check (self test)' } })).body);
  const key = made.key as string;
  const at = await jira.projectAndTypeOf(key);
  const holds = async () => {
    const answer = await jira.workflowsOf(at.projectId, at.issueTypeId);
    const done = new Set((answer.statuses ?? []).filter((s: any) => s.statusCategory === 'DONE').map((s: any) => s.statusReference));
    const steps = (answer.workflows ?? []).flatMap((w: any) => w.transitions).filter((t: any) => done.has(t.toStatusReference));
    return { answer, steps, all: steps.length > 0 && steps.every((t: any) => (t.validators ?? []).some((v: any) => v.parameters?.key === ari)) };
  };
  try {
    const before = await holds();
    steps.push({ step: 'the rule is not on the project before the press', ok: !before.all, detail: { stepsIntoDone: before.steps.length } });
    const pressed = await guardProject(key);
    steps.push({ step: 'the press answers that the rule is on', ok: pressed.on === true, detail: pressed.message });
    const after = await holds();
    steps.push({ step: "Jira's own workflow holds the rule on every step into Done", ok: after.all, detail: { stepsIntoDone: after.steps.length } });
    const again = await guardProject(key);
    steps.push({ step: 'a second press changes nothing', ok: again.on === true, detail: again.message });
  } catch (e: any) {
    steps.push({ step: 'error', ok: false, detail: String(e?.message ?? e).slice(0, 300) });
  } finally {
    // Put the project back as it was: the rule off every step, the stored mark gone, the temporary work item deleted.
    try {
      const now = await holds();
      const body = {
        statuses: now.answer.statuses,
        workflows: (now.answer.workflows ?? []).map((w: any) => ({ id: w.id, version: w.version, description: w.description ?? '', statuses: w.statuses, transitions: w.transitions.map((t: any) => ({ ...t, validators: (t.validators ?? []).filter((v: any) => v.parameters?.key !== ari) })) })),
      };
      await jira.updateWorkflows(body);
    } catch { /* read back below */ }
    await kvs.delete(`rule:${project}`);
    await ask(route`/rest/api/3/issue/${key}`, { method: 'DELETE' });
    steps.push({ step: 'the project is put back (rule off, mark gone, work item deleted)', ok: !(await holds()).steps.some((t: any) => (t.validators ?? []).some((v: any) => v.parameters?.key === ari)), detail: key });
  }
  return json(200, { ok: steps.every((s) => s.ok), steps });
}
