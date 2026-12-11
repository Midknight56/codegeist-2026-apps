// One press: the rule on a project's own workflow. Only a site admin may ask. A workflow other projects use is left alone, because
// the rule would reach them too.
import { randomUUID } from 'node:crypto';
import { getAppContext } from '@forge/api';
import { jira, route, withApp } from './jira';
import { isSiteAdmin } from './sampleproject';
import { isEnforced, ruleAris, withRule } from './workflow';

const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

async function read(res: any, what: string): Promise<any> {
  if (!res.ok) throw new Error(`${what} failed: HTTP ${res.status}`);
  return res.json();
}

export async function setRule(accountId: string, projectKey: string, on: boolean): Promise<{ ok: boolean; message: string }> {
  if (!/^[A-Z][A-Z0-9_]+$/.test(projectKey)) throw new Error('Pick a project first');
  if (!(await isSiteAdmin(accountId))) throw new Error('Only a site admin can change a workflow');
  // As the app, after the person was shown to be an admin: a workflow is the site's own configuration.
  return withApp(() => apply(projectKey, on));
}

/** The same without the admin question, for the project the app itself has just made. */
export async function apply(projectKey: string, on: boolean): Promise<{ ok: boolean; message: string }> {
  const app = getAppContext();
  const aris = ruleAris(app.appAri.appId, app.environmentAri.environmentId);
  if (!aris) throw new Error('The app could not name its own rule');
  const project = await read(await jira(route`/rest/api/3/project/${projectKey}`), 'Reading the project');
  const name = String(project.name ?? projectKey);
  if (project.style !== 'classic') return { ok: false, message: `Nothing was changed. ${name} is a team managed project. Add the rule in its own workflow editor.` };
  const seen = new Set<string>();
  const mine: { name: string; answer: any }[] = [];
  const shared: string[] = [];
  for (const type of (project.issueTypes ?? []) as { id: string }[]) {
    const answer = await read(await jira(route`/rest/api/3/workflows`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ projectAndIssueTypes: [{ projectId: String(project.id), issueTypeId: String(type.id) }] }) }), 'Reading the workflow');
    for (const w of answer.workflows ?? []) {
      if (seen.has(w.id)) continue;
      seen.add(w.id);
      const used = await read(await jira(route`/rest/api/3/workflow/${String(w.id)}/projectUsages?maxResults=50`), 'Reading who uses the workflow');
      const others = (used.projects?.values ?? []).filter((p: any) => String(p.id) !== String(project.id));
      if (others.length > 0 || used.projects?.nextPageToken) shared.push(String(w.name));
      else mine.push({ name: String(w.name), answer: { statuses: answer.statuses, workflows: [w] } });
    }
  }
  let changed = 0;
  for (const m of mine) {
    const body = withRule(m.answer, [aris.expression, aris.conflict], on, () => randomUUID());
    if (!body) continue;
    await read(await jira(route`/rest/api/3/workflows/update`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body) }), 'Changing the workflow');
    changed++;
  }
  const left = shared.length ? ` The workflow "${shared.join('", "')}" is also used by other projects. Add the rule there by hand, if all of them should have it.` : '';
  if (!changed && shared.length) return { ok: false, message: `Nothing was changed.${left}` };
  const now = on ? `In ${name}, a person who stepped out can no longer move a work item into Done.` : `The rule is off in ${name}.`;
  return { ok: true, message: `${changed ? 'Done.' : 'It was already so.'} ${now}${left}` };
}

/**
 * Is a person with a declared interest stopped at the step into Done in this project, even if they never press Hand over? Read from the
 * project's workflows as the app: true only when every step into a done status holds the function validator. A team managed project
 * has no workflow the app can read, so it answers null (not known).
 */
export async function ruleStatusOf(projectKey: string): Promise<{ enforced: boolean | null; message: string }> {
  if (!/^[A-Z][A-Z0-9_]+$/.test(projectKey)) throw new Error('Pick a project first');
  const app = getAppContext();
  const aris = ruleAris(app.appAri.appId, app.environmentAri.environmentId);
  if (!aris) return { enforced: null, message: 'The app could not name its own rule.' };
  const project = await read(await jira(route`/rest/api/3/project/${projectKey}`), 'Reading the project');
  if (project.style !== 'classic') return { enforced: null, message: `${project.name ?? projectKey} is a team managed project: its workflow can only be read and changed in its own editor.` };
  const seen = new Set<string>();
  const statuses: any[] = [];
  const workflows: any[] = [];
  for (const type of (project.issueTypes ?? []) as { id: string }[]) {
    const answer = await read(await jira(route`/rest/api/3/workflows`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ projectAndIssueTypes: [{ projectId: String(project.id), issueTypeId: String(type.id) }] }) }), 'Reading the workflow');
    statuses.push(...(answer.statuses ?? []));
    for (const w of answer.workflows ?? []) if (!seen.has(w.id)) { seen.add(w.id); workflows.push(w); }
  }
  const enforced = isEnforced({ statuses, workflows }, aris.conflict);
  return { enforced, message: enforced ? 'Enforced: a person who declared an interest cannot move a work item here into Done, whether or not they pressed Hand over.' : 'Not enforced: Jira does not yet stop a person with a declared interest who never presses Hand over. A site admin adds the rule in Settings and privacy, step 3.' };
}
