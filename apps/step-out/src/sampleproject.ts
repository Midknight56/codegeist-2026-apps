// An empty site (docs/BUILD.md): a new site may hold no project. "Create a starter project" makes one from Jira's own template,
// puts one open work item in it and records it. "Remove the starter" removes it,
// and only it: the ledger must hold the key, and the mark must still be in the project's description. A work item a person added
// is never removed: then only the loader's own work item goes, and the project stays.
import { kvs } from '@forge/kvs';
import { plural } from '@cg/kit';
import { jira, route, withApp } from './jira';
import { SAMPLE_VENDOR, clearOwnInterest, clearSampleCase, seedOwnInterest, seedSampleCase } from './samplecase';
import { PROP_APPROVERS, PROP_COUNTERPARTY, PROP_NEEDED } from './panel';
import { getKeepers, setKeepers, touch } from './store';

export const SAMPLE_TEMPLATE = 'com.atlassian.jira-core-project-templates:jira-core-simplified-project-management';
export const SAMPLE_PROJECT_MARK = '[Made by the Step Out sample]';
const LEDGER = 'sample:project';

export const SAMPLE_ITEM = 'Approve the Northwind Ltd order';

export interface SampleProject {
  key: string;
  id: string;
  at: string;
  /** The work items the loader made and has not removed. Missing on a record made before this list was kept. */
  items?: string[];
  /** The person who made the project. Their one made up declaration in it is taken out again with the sample. */
  declarer?: string;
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
    console.log(`STEPOUT new project: the admin role was not given: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
  }
}

export async function makeSampleProject(me: string): Promise<{ key: string; issueKey: string }> {
  if (!(await isSiteAdmin(me))) throw new Error('Only a site admin can make a starter project');
  // As the app, so no consent screen stands between the person and the sample. It touches only the project it makes.
  return withApp(() => buildSampleProject(me));
}

/** The work item gets its vendor and its approver, so the first look shows who must step out. With no keeper yet, the maker is one. */
async function showAStepOut(issueKey: string, me: string): Promise<void> {
  const set = async (name: string, value: unknown) => {
    await must(await jira(route`/rest/api/3/issue/${issueKey}/properties/${name}`, { method: 'PUT', ...body(value) }), 'Setting up the work item');
  };
  await seedSampleCase();
  await seedOwnInterest(me);
  await set(PROP_COUNTERPARTY, SAMPLE_VENDOR);
  await set(PROP_APPROVERS, ['sample-dana', me]);
  await set(PROP_NEEDED, 1);
  if ((await getKeepers()).length === 0) {
    await setKeepers([me]);
    await touch(me);
  }
}

async function buildSampleProject(me: string): Promise<{ key: string; issueKey: string }> {
  // A key and a name that are both free: STO and "Marlow and Finch", then STO2 and "Marlow and Finch 2", and so on.
  let made: any = null;
  for (let n = 1; n <= 20 && !made; n++) {
    const key = n === 1 ? 'STO' : `STO${n}`;
    if ((await jira(route`/rest/api/3/project/${key}`)).status !== 404) continue;
    const res = await jira(route`/rest/api/3/project`, {
      method: 'POST',
      ...body({ key, name: n === 1 ? 'Marlow and Finch' : `Marlow and Finch ${n}`, description: `Made so you can try Step Out. Removed with the starter. ${SAMPLE_PROJECT_MARK}`, projectTypeKey: 'business', projectTemplateKey: SAMPLE_TEMPLATE, leadAccountId: me, assigneeType: 'PROJECT_LEAD' }),
    });
    if (res.status === 400 && JSON.stringify(await res.json()).includes('projectName')) continue;
    made = await (await must(res, 'Making the starter project')).json();
  }
  if (!made) throw new Error('No free project name was found for the new project');
  const record: SampleProject = { key: made.key, id: String(made.id), at: new Date().toISOString(), items: [], declarer: me };
  await kvs.set(LEDGER, record);
  await giveProjectAdmin(made.key, me);
  const meta = await (await must(await jira(route`/rest/api/3/project/${made.key}?expand=issueTypes`), 'Reading the project')).json();
  const type = (meta.issueTypes ?? []).find((t: any) => !t.subtask) ?? (await (await jira(route`/rest/api/3/project/${made.key}`)).json()).issueTypes?.find((t: any) => !t.subtask);
  if (!type) throw new Error('The starter project has no work item type');
  const issue = await (await must(await jira(route`/rest/api/3/issue`, { method: 'POST', ...body({ fields: { project: { key: made.key }, issuetype: { id: type.id }, summary: SAMPLE_ITEM, assignee: { accountId: me } } }) }), 'Making a work item')).json();
  await kvs.set(LEDGER, { ...record, items: [issue.key] });
  // The project is made either way. A refusal here is logged, and the panel then asks for the vendor as on any work item.
  await showAStepOut(issue.key, me).catch((e) => console.log(`STEPOUT sample case: ${String((e as Error)?.message ?? e).slice(0, 120)}`));
  return { key: made.key, issueKey: issue.key };
}

/** Removes the project the starter made, when there is one. Returns a sentence to add to the message, or null when there was none. */
export async function removeSampleProject(accountId: string): Promise<string | null> {
  const mine = await getSampleProject();
  if (!mine) return null;
  if (!(await isSiteAdmin(accountId))) return 'The starter project stays: only a site admin can remove the starter project.';
  const message = await withApp(() => deleteSampleProject(mine));
  // The made up people go once the app's own work item is gone.
  const left = await getSampleProject();
  if (!left || (left.items ?? []).length === 0) {
    await clearSampleCase();
    if (mine.declarer) await clearOwnInterest(mine.declarer);
  }
  return message;
}

async function deleteSampleProject(mine: SampleProject): Promise<string> {
  const res = await jira(route`/rest/api/3/project/${mine.key}`);
  if (res.status === 404) {
    await kvs.delete(LEDGER);
    return `The starter project ${mine.key} was already gone.`;
  }
  await must(res, 'Reading the project');
  const description = String((await res.json()).description ?? '');
  if (!description.includes(SAMPLE_PROJECT_MARK)) {
    await kvs.delete(LEDGER);
    return `Project ${mine.key} no longer says the starter made it, so it is left alone.`;
  }
  const others = await holdsOtherItems(mine);
  if (others === null) return `The project ${mine.key} stays, because its work items could not be read. Try again.`;
  if (others) return removeOwnItems(mine);
  await must(await jira(route`/rest/api/3/project/${mine.key}?enableUndo=false`, { method: 'DELETE' }), 'Removing the starter project');
  await kvs.delete(LEDGER);
  return `Removed the starter project ${mine.key}.`;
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
  ].filter(Boolean).join(' ');
}
