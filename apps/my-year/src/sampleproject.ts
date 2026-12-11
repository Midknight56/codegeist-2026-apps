// An empty site (docs/BUILD.md): a new site may hold no project. "Create a starter project" makes one from Jira's own template,
// puts three finished work items in it (assigned to the person who clicked) and records it. "Remove the starter project" removes it,
// and only it: the ledger must hold the key, and the mark must still be in the project's description. A work item a person added
// is never removed: then only the loader's own work items go, and the project stays.
import { kvs } from '@forge/kvs';
import { plural } from '@cg/kit';
import { asPerson, jira, route, withApp } from './jira';

export const SAMPLE_TEMPLATE = 'com.atlassian.jira-core-project-templates:jira-core-simplified-project-management';
export const SAMPLE_PROJECT_MARK = '[Made by the My Year sample]';
const LEDGER = 'sample:project';

export const SAMPLE_ITEMS = ['Refresh the supplier price list', 'Fix the late invoice reminders', 'Plan the quarter with the team'];

export interface SampleProject {
  key: string;
  id: string;
  at: string;
  /** The work items the loader made and has not removed. Missing on a record made before this list was kept. */
  items?: string[];
}
export const getSampleProject = async (): Promise<SampleProject | null> => ((await kvs.get(LEDGER)) as SampleProject | undefined) ?? null;

async function must(res: any, what: string): Promise<any> {
  if (!res.ok) throw new Error(`${what} failed (HTTP ${res.status})`);
  return res;
}
const body = (o: unknown) => ({ headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(o) });

/**
 * Is this account a site admin? Asked as the app, so the person is not asked to allow access first.
 * The account must come from the request context, never from an input.
 */
export async function isSiteAdmin(accountId: string): Promise<boolean> {
  if (!accountId) return false;
  try {
    const res = await withApp(() => jira(route`/rest/api/3/permissions/check`, { method: 'POST', ...body({ accountId, globalPermissions: ['ADMINISTER'] }) }));
    return res.ok && ((await res.json()).globalPermissions ?? []).includes('ADMINISTER');
  } catch {
    return false;
  }
}

/**
 * The person who asked for the project gets its admin role, so they can delete their own work items in it. The account must come
 * from the request context, never from an input. A refusal does not stop the sample.
 */
async function giveProjectAdmin(key: string, accountId: string): Promise<void> {
  try {
    const roles = (await (await must(await jira(route`/rest/api/3/project/${key}/roledetails`), 'Reading the roles')).json()) as { id: number; name: string; admin?: boolean }[];
    // Seen live: the projects these templates make mark no role as admin, so then the role with Jira's own default name.
    const admin = roles.find((r) => r.admin) ?? roles.find((r) => /^administrators?$/i.test(r.name));
    if (!admin) throw new Error('no admin role was found');
    await must(await jira(route`/rest/api/3/project/${key}/role/${String(admin.id)}`, { method: 'POST', ...body({ user: [accountId] }) }), 'Giving the admin role');
  } catch (e) {
    console.log(`MYYEAR new project: the admin role was not given: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
  }
}

export async function makeSampleProject(me: string): Promise<{ key: string; items: number }> {
  if (!(await isSiteAdmin(me))) throw new Error('Only a site admin can make a starter project');
  // One call as the person first. If they have not allowed the app yet, Jira's "Allow access" box opens here, before anything is made.
  // It must be a call the app holds a permission for (read:jira-work here). One it does not hold asks to be allowed for ever.
  await must(await jira(route`/rest/api/3/mypermissions?permissions=BROWSE_PROJECTS`), 'Checking that the app may act for you');
  // The rest is the app's own work. It touches only the project it makes.
  return withApp(() => buildSampleProject(me));
}

async function buildSampleProject(me: string): Promise<{ key: string; items: number }> {
  // A key and a name that are both free: MYS and "My Year work", then MYS2 and "My Year work 2", and so on.
  let made: any = null;
  for (let n = 1; n <= 20 && !made; n++) {
    const key = n === 1 ? 'MYS' : `MYS${n}`;
    if ((await jira(route`/rest/api/3/project/${key}`)).status !== 404) continue;
    const res = await jira(route`/rest/api/3/project`, {
      method: 'POST',
      ...body({ key, name: n === 1 ? 'My Year work' : `My Year work ${n}`, description: `Made so you can try My Year. Removed with the starter project. ${SAMPLE_PROJECT_MARK}`, projectTypeKey: 'business', projectTemplateKey: SAMPLE_TEMPLATE, leadAccountId: me, assigneeType: 'PROJECT_LEAD' }),
    });
    if (res.status === 400 && JSON.stringify(await res.json()).includes('projectName')) continue;
    made = await (await must(res, 'Making the starter project')).json();
  }
  if (!made) throw new Error('No free project name was found for the new project');
  const record: SampleProject = { key: made.key, id: String(made.id), at: new Date().toISOString(), items: [] };
  await kvs.set(LEDGER, record);
  await giveProjectAdmin(made.key, me);
  const meta = await (await must(await jira(route`/rest/api/3/project/${made.key}?expand=issueTypes`), 'Reading the project')).json();
  const type = (meta.issueTypes ?? []).find((t: any) => !t.subtask) ?? (await (await jira(route`/rest/api/3/project/${made.key}`)).json()).issueTypes?.find((t: any) => !t.subtask);
  if (!type) throw new Error('The starter project has no work item type');
  for (const summary of SAMPLE_ITEMS) {
    const issue = await (await must(await jira(route`/rest/api/3/issue`, { method: 'POST', ...body({ fields: { project: { key: made.key }, issuetype: { id: type.id }, summary, assignee: { accountId: me } } }) }), 'Making a work item')).json();
    record.items!.push(issue.key);
    await kvs.set(LEDGER, record);
    await finish(issue.key);
  }
  return { key: made.key, items: SAMPLE_ITEMS.length };
}

/**
 * The person moves it to Done, not the app: My Year counts what a person finished by who made that change, so a move by the app
 * would count as nobody's work.
 */
async function finish(key: string): Promise<void> {
  const move = async () => {
    const tr = await (await must(await jira(route`/rest/api/3/issue/${key}/transitions`), 'Reading the moves')).json();
    const done = (tr.transitions ?? []).find((t: any) => t.to?.statusCategory?.key === 'done');
    if (!done) throw new Error(`No move to Done on ${key}`);
    await must(await jira(route`/rest/api/3/issue/${key}/transitions`, { method: 'POST', ...body({ transition: { id: done.id } }) }), 'Moving to Done');
  };
  await asPerson(move);
}

export async function removeSampleProject(accountId: string): Promise<{ message: string }> {
  if (!(await isSiteAdmin(accountId))) throw new Error('Only a site admin can remove the starter project');
  return withApp(() => deleteSampleProject());
}

async function deleteSampleProject(): Promise<{ message: string }> {
  const mine = await getSampleProject();
  if (!mine) return { message: 'There is no starter project to remove.' };
  const res = await jira(route`/rest/api/3/project/${mine.key}`);
  if (res.status === 404) {
    await kvs.delete(LEDGER);
    return { message: `The starter project ${mine.key} was already gone.` };
  }
  await must(res, 'Reading the project');
  const description = String((await res.json()).description ?? '');
  if (!description.includes(SAMPLE_PROJECT_MARK)) {
    await kvs.delete(LEDGER);
    return { message: `Project ${mine.key} no longer says the starter made it, so it is left alone.` };
  }
  const others = await holdsOtherItems(mine);
  if (others === null) return { message: `The project ${mine.key} stays, because its work items could not be read. Try again.` };
  if (others) return { message: await removeOwnItems(mine) };
  await must(await jira(route`/rest/api/3/project/${mine.key}?enableUndo=false`, { method: 'DELETE' }), 'Removing the starter project');
  await kvs.delete(LEDGER);
  return { message: `Removed the starter project ${mine.key}. Nothing else was touched.` };
}

/** True when the project holds a work item the loader did not make. Null when Jira could not say. */
async function holdsOtherItems(mine: SampleProject): Promise<boolean | null> {
  const own = new Set(mine.items ?? []);
  // One more than the loader's own: if there is any other work item, at least one of these is it.
  const res = await jira(route`/rest/api/3/search/jql`, { method: 'POST', ...body({ jql: `project = "${mine.key}"`, fields: ['created'], maxResults: own.size + 1 }) });
  if (!res.ok) return null;
  return (((await res.json()) as any).issues ?? []).some((i: any) => !own.has(i.key));
}

/** The project holds a person's work, so only the loader's own work items go. Subtasks are never taken along. */
async function removeOwnItems(mine: SampleProject): Promise<string> {
  const stays = `The project ${mine.key} stays, because it holds work items`;
  if (!mine.items) return `${stays} and this starter kept no list of its own. Delete the project in Jira to remove it.`;
  let removed = 0;
  const left: string[] = [];
  for (const key of mine.items) {
    const res = await jira(route`/rest/api/3/issue/${key}`, { method: 'DELETE' });
    if (res.ok) removed++;
    else if (res.status !== 404) left.push(key);
  }
  await kvs.set(LEDGER, { ...mine, items: left });
  return [
    removed > 0 ? `Removed ${plural(removed, 'work item')} the starter made.` : '',
    `${stays} a person added.`,
    left.length > 0 ? `The app could not delete ${plural(left.length, 'work item')} it made. Delete ${left.length === 1 ? 'it' : 'them'} in Jira.` : '',
    'Nothing else was touched.',
  ].filter(Boolean).join(' ');
}
