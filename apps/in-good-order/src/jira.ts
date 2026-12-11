import apiNs, { route } from '@forge/api';
const api: typeof apiNs = (apiNs as any).default ?? apiNs;

import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Who a Jira call runs as. The default is the person who clicked: Jira then checks their rights and shows only what they may see.
 * `withApp` runs one call chain as the app, for work that has no person (an event, a scheduled run, the self test). The mode is held in
 * the call chain, not in a module variable, so a request that runs at the same time on the same warm container is never switched.
 */
const actor = new AsyncLocalStorage<'app'>();
export function withApp<T>(fn: () => Promise<T>): Promise<T> {
  return actor.run('app', fn);
}
export const currentActor = (): 'app' | 'user' => (actor.getStore() === 'app' ? 'app' : 'user');
const who = () => (actor.getStore() === 'app' ? api.asApp() : api.asUser());

/** A Jira answer that was not ok, with its status, so a caller can tell "gone" (404) from "not allowed" (403). */
export class JiraError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export interface Attachment {
  id: string;
  fileName: string;
  size: number;
  mimeType: string;
  created: string;
}

export interface IssueInfo {
  key: string;
  id: string;
  summary: string;
  projectKey: string;
  /** Who raised the request: the customer, on a service project. */
  reporterId: string | null;
  labels: string[];
  created: string;
  attachments: Attachment[];
}

async function must(res: any, what: string): Promise<any> {
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new JiraError(`${what} failed: HTTP ${res.status} ${text.slice(0, 200)}`, res.status);
  }
  return res;
}

/** Phones name every photo "image.jpg". The first keeps its name; each later one is numbered, before its ending. */
export function displayNames<T extends { fileName: string; created: string }>(list: T[]): T[] {
  const names = new Map<T, string>();
  const used = new Set<string>();
  for (const a of [...list].sort((x, y) => x.created.localeCompare(y.created))) {
    const dot = a.fileName.lastIndexOf('.');
    const [stem, end] = dot > 0 ? [a.fileName.slice(0, dot), a.fileName.slice(dot)] : [a.fileName, ''];
    let name = a.fileName;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${stem} (${n})${end}`;
    used.add(name.toLowerCase());
    names.set(a, name);
  }
  return list.map((a) => ({ ...a, fileName: names.get(a)! }));
}

export async function getIssue(key: string): Promise<IssueInfo> {
  const res = await must(
    await who().requestJira(route`/rest/api/3/issue/${key}?fields=summary,attachment,project,labels,created,reporter`),
    'Reading the request',
  );
  const j: any = await res.json();
  return {
    key: j.key,
    id: j.id,
    summary: j.fields.summary,
    projectKey: j.fields.project.key,
    reporterId: j.fields.reporter?.accountId ?? null,
    labels: j.fields.labels ?? [],
    created: j.fields.created ?? '',
    // Oldest first, each with its own name, so a corrected copy sent under the same name is a second file, not the same one.
    attachments: displayNames((j.fields.attachment ?? []).map((a: any) => ({
      id: String(a.id),
      fileName: a.filename,
      size: a.size,
      mimeType: a.mimeType,
      created: a.created,
    })).sort((x: any, y: any) => String(x.created).localeCompare(String(y.created)))),
  };
}

export async function getProperty<T>(key: string, prop: string): Promise<T | null> {
  const res = await who().requestJira(route`/rest/api/3/issue/${key}/properties/${prop}`);
  if (res.status === 404) return null;
  await must(res, 'Reading a property');
  const j: any = await res.json();
  return j.value as T;
}

export async function setProperty(key: string, prop: string, value: unknown): Promise<void> {
  await must(
    await who().requestJira(route`/rest/api/3/issue/${key}/properties/${prop}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(value),
    }),
    'Saving a property',
  );
}

/** The file bytes, read as the person (or as the app inside withApp). Jira checks the person's right to the attachment. */
export async function download(id: string): Promise<Uint8Array> {
  const res = await must(await who().requestJira(route`/rest/api/3/attachment/content/${id}`), 'Downloading a file');
  return new Uint8Array(await res.arrayBuffer());
}

/** Jira's small picture of an attachment as a data address, or null when it has none. */
export async function thumbnail(id: string): Promise<string | null> {
  try {
    const res = await who().requestJira(route`/rest/api/3/attachment/thumbnail/${id}?redirect=false&width=120&height=120`);
    if (!res.ok) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length === 0 || bytes.length > 200_000) return null;
    const type = res.headers?.get?.('content-type') ?? 'image/png';
    return `data:${/^image\/(png|jpeg|gif)/.test(type) ? type.split(';')[0] : 'image/png'};base64,${bytes.toString('base64')}`;
  } catch {
    return null;
  }
}

export function adf(text: string): unknown {
  const paras = text.split(/\n{2,}/).map((p) => ({
    type: 'paragraph',
    content: p.split('\n').flatMap((line, i, arr) => {
      const nodes: unknown[] = [{ type: 'text', text: line.length ? line : ' ' }];
      if (i < arr.length - 1) nodes.push({ type: 'hardBreak' });
      return nodes;
    }),
  }));
  return { type: 'doc', version: 1, content: paras };
}

export async function addComment(key: string, text: string): Promise<void> {
  await must(
    await who().requestJira(route`/rest/api/3/issue/${key}/comment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: adf(text) }),
    }),
    'Adding the comment',
  );
}

/**
 * A comment on a request, with who can read it. On a service request a customer reads public comments only, so an override reason or
 * an audit line is written as an internal note. A work item that is no service request has no portal: the plain comment is used. A
 * refusal is never turned into another kind of comment.
 */
export async function addRequestComment(key: string, text: string, isPublic: boolean): Promise<void> {
  const res = await who().requestJira(route`/rest/servicedeskapi/request/${key}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ body: text, public: isPublic }),
  });
  if (res.status === 404) return addComment(key, text);
  await must(res, 'Adding the comment');
}

export async function deleteProperty(key: string, prop: string): Promise<void> {
  const res = await who().requestJira(route`/rest/api/3/issue/${key}/properties/${prop}`, { method: 'DELETE' });
  if (res.status !== 404) await must(res, 'Removing a property');
}

/** The request type of a service request, or null: no service request, or it could not be read. */
export async function requestTypeOf(key: string): Promise<string | null> {
  try {
    const res = await who().requestJira(route`/rest/servicedeskapi/request/${key}`);
    if (!res.ok) return null;
    const id = ((await res.json()) as any).requestTypeId;
    return id ? String(id) : null;
  } catch {
    return null;
  }
}

/** The request types of a service project, for the settings screen. Empty for any other project. */
export async function requestTypes(projectKey: string): Promise<{ id: string; name: string }[]> {
  try {
    const dr = await who().requestJira(route`/rest/servicedeskapi/servicedesk?limit=50`);
    if (!dr.ok) return [];
    const desk = (((await dr.json()) as any).values ?? []).find((d: any) => d.projectKey === projectKey);
    if (!desk) return [];
    const tr = await who().requestJira(route`/rest/servicedeskapi/servicedesk/${String(desk.id)}/requesttype?limit=100`);
    if (!tr.ok) return [];
    return (((await tr.json()) as any).values ?? []).map((t: any) => ({ id: String(t.id), name: String(t.name) }));
  } catch {
    return [];
  }
}

/**
 * Makes the request through the service desk API, with a real request type, so the customer portal shows it.
 * Returns null when the project is not a service project or no request type needs only a summary and a description.
 */
export async function createServiceRequest(projectKey: string, summary: string, description: string): Promise<{ key: string; id: string; requestType: string } | null> {
  const dr = await who().requestJira(route`/rest/servicedeskapi/servicedesk?limit=50`);
  if (!dr.ok) return null;
  const desks: any = await dr.json();
  const desk = (desks.values ?? []).find((d: any) => d.projectKey === projectKey);
  if (!desk) return null;
  const tr = await who().requestJira(route`/rest/servicedeskapi/servicedesk/${desk.id}/requesttype?limit=50`);
  if (!tr.ok) return null;
  const types: any = await tr.json();
  for (const rt of (types.values ?? []).slice(0, 12)) {
    const fr = await who().requestJira(route`/rest/servicedeskapi/servicedesk/${desk.id}/requesttype/${rt.id}/field`);
    if (!fr.ok) continue;
    const fields: any = await fr.json();
    const list: any[] = fields.requestTypeFields ?? [];
    const required = list.filter((f) => f.required).map((f) => f.fieldId);
    if (!required.every((id: string) => id === 'summary' || id === 'description')) continue;
    const values: Record<string, string> = { summary };
    if (list.some((f) => f.fieldId === 'description')) values.description = description;
    const res = await who().requestJira(route`/rest/servicedeskapi/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ serviceDeskId: String(desk.id), requestTypeId: String(rt.id), requestFieldValues: values }),
    });
    if (!res.ok) continue;
    const j: any = await res.json();
    return { key: j.issueKey, id: String(j.issueId), requestType: rt.name };
  }
  return null;
}

export async function createRequestIssue(projectKey: string, summary: string): Promise<{ key: string; id: string; requestType: string | null }> {
  const viaDesk = await createServiceRequest(projectKey, summary, 'Opening a business account for Northbridge Trading. The documents are attached.');
  // No label: the request carries a property, and the app keeps its own list of what it made.
  if (viaDesk) return viaDesk;
  const pr = await must(await who().requestJira(route`/rest/api/3/project/${projectKey}`), 'Reading the project');
  const p: any = await pr.json();
  const types: any[] = p.issueTypes ?? [];
  const type = types.find((t) => !t.subtask && t.name === 'Task') ?? types.find((t) => !t.subtask && t.hierarchyLevel === 0) ?? types.find((t) => !t.subtask);
  if (!type) throw new Error('This project has no issue type that can hold a request');
  const res = await must(
    await who().requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: { project: { key: projectKey }, issuetype: { id: type.id }, summary },
      }),
    }),
    'Creating the request',
  );
  const j: any = await res.json();
  return { key: j.key, id: j.id, requestType: null };
}

export async function attachFile(key: string, name: string, bytes: Uint8Array, mime: string): Promise<void> {
  const form = new FormData();
  form.append('file', new Blob([bytes as unknown as BlobPart], { type: mime }), name);
  await must(
    await who().requestJira(route`/rest/api/3/issue/${key}/attachments`, {
      method: 'POST',
      headers: { 'X-Atlassian-Token': 'no-check' },
      body: form as any,
    }),
    `Attaching ${name}`,
  );
}

export async function deleteIssue(key: string): Promise<void> {
  await must(await who().requestJira(route`/rest/api/3/issue/${key}?deleteSubtasks=true`, { method: 'DELETE' }), 'Deleting the request');
}

/**
 * Is this account a site admin? Asked as the app, so the person is not asked to allow access first.
 * The account must come from the request context, never from an input.
 */
export async function isSiteAdmin(accountId: string): Promise<boolean> {
  try {
    const res = await api.asApp().requestJira(route`/rest/api/3/permissions/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ accountId, globalPermissions: ['ADMINISTER'] }),
    });
    if (!res.ok) return false;
    return (((await res.json()) as any).globalPermissions ?? []).includes('ADMINISTER');
  } catch {
    return false;
  }
}

/** True when no project has this key yet (Jira answers 404). */
export async function projectKeyFree(key: string): Promise<boolean> {
  const res = await who().requestJira(route`/rest/api/3/project/${key}`);
  if (res.status === 404) return true;
  await must(res, 'Checking the project key');
  return false;
}

/** Makes a project. The template makes the real thing: a service project gets Queues and a portal. */
/** The workflows of one work type of a project, as Jira's workflow editor holds them. */
export async function workflowsOf(projectId: string, issueTypeId: string): Promise<any> {
  const res = await must(
    await who().requestJira(route`/rest/api/3/workflows`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ projectAndIssueTypes: [{ projectId, issueTypeId }] }) }),
    'Reading the workflow',
  );
  return res.json();
}

/**
 * Which of these workflows no project but this one uses. A workflow belongs to workflow schemes, and a scheme is assigned to projects:
 * a workflow is this project's own when every scheme that holds it is assigned to this project alone. Read from the schemes and the
 * assignments, not from a name, because a project's key can be renamed and the workflow keeps the old one.
 */
export async function ownWorkflows(names: string[], projectId: string): Promise<Set<string>> {
  const getJson = async (path: ReturnType<typeof route>, what: string) => (await must(await who().requestJira(path, { headers: { Accept: 'application/json' } }), what)).json() as Promise<any>;
  const schemes: { id: string; holds: Set<string> }[] = [];
  for (let start = 0; start < 1000; start += 50) {
    const page = await getJson(route`/rest/api/3/workflowscheme?startAt=${start}&maxResults=50`, 'Reading the workflow schemes');
    for (const s of page.values ?? []) schemes.push({ id: String(s.id), holds: new Set([s.defaultWorkflow, ...Object.values(s.issueTypeMappings ?? {})].filter(Boolean).map(String)) });
    if (page.isLast !== false) break;
  }
  const projects: string[] = [];
  for (let start = 0; start < 1000; start += 50) {
    const page = await getJson(route`/rest/api/3/project/search?startAt=${start}&maxResults=50`, 'Reading the projects');
    for (const p of page.values ?? []) projects.push(String(p.id));
    if (page.isLast !== false) break;
  }
  const of = new Map<string, Set<string>>();
  for (let i = 0; i < projects.length; i += 50) {
    // A URLSearchParams goes in as it is. A text would be percent-encoded by route, "=" and "&" too, and Jira would get no projectId.
    const ids = new URLSearchParams();
    for (const id of projects.slice(i, i + 50)) ids.append('projectId', id);
    const page = await getJson(route`/rest/api/3/workflowscheme/project?${ids}`, 'Reading which scheme each project uses');
    for (const v of page.values ?? []) of.set(String(v.workflowScheme?.id), new Set([...(of.get(String(v.workflowScheme?.id)) ?? []), ...(v.projectIds ?? []).map(String)]));
  }
  const own = new Set<string>();
  for (const name of names) {
    const holding = schemes.filter((s) => s.holds.has(name));
    const used = holding.map((s) => of.get(s.id) ?? new Set<string>());
    if (holding.length > 0 && used.every((u) => u.size === 0 || (u.size === 1 && u.has(projectId))) && used.some((u) => u.has(projectId))) own.add(name);
  }
  return own;
}

export async function updateWorkflows(body: unknown): Promise<void> {
  await must(
    await who().requestJira(route`/rest/api/3/workflows/update`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) }),
    'Changing the workflow',
  );
}

/** The project and work type of a work item, by their ids. */
export async function projectAndTypeOf(key: string): Promise<{ projectId: string; issueTypeId: string; projectKey: string }> {
  const res = await must(await who().requestJira(route`/rest/api/3/issue/${key}?fields=project,issuetype`), 'Reading the request');
  const f = ((await res.json()) as any).fields;
  return { projectId: String(f.project.id), issueTypeId: String(f.issuetype.id), projectKey: String(f.project.key) };
}

export async function createProject(body: { key: string; name: string; description: string; projectTypeKey: string; projectTemplateKey: string; leadAccountId: string }): Promise<{ key: string; id: string }> {
  const res = await must(
    await who().requestJira(route`/rest/api/3/project`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ...body, assigneeType: 'PROJECT_LEAD' }),
    }),
    'Making the new project',
  );
  const j: any = await res.json();
  return { key: j.key, id: String(j.id) };
}

/**
 * The person who asked for the project gets its admin role, so they can delete their own work items in it. The account must come
 * from the request context, never from an input. A refusal does not stop the sample.
 */
export async function giveProjectAdmin(key: string, accountId: string): Promise<void> {
  try {
    const roles = (await (await must(await who().requestJira(route`/rest/api/3/project/${key}/roledetails`), 'Reading the roles')).json()) as { id: number; name: string; admin?: boolean }[];
    // Seen live: the projects these templates make mark no role as admin, so then the role with Jira's own default name.
    const admin = roles.find((r) => r.admin) ?? roles.find((r) => /^administrators?$/i.test(r.name));
    if (!admin) throw new Error('no admin role was found');
    await must(
      await who().requestJira(route`/rest/api/3/project/${key}/role/${String(admin.id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ user: [accountId] }),
      }),
      'Giving the admin role',
    );
  } catch (e) {
    console.log(`IGGO new project: the admin role was not given: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
  }
}

export async function projectDescription(key: string): Promise<string | null> {
  const res = await who().requestJira(route`/rest/api/3/project/${key}`);
  if (res.status === 404) return null;
  await must(res, 'Reading the project');
  return String(((await res.json()) as any).description ?? '');
}

/** Deletes a project for good (no trash). The caller has checked that the sample made it. */
export async function deleteProject(key: string): Promise<void> {
  await must(await who().requestJira(route`/rest/api/3/project/${key}?enableUndo=false`, { method: 'DELETE' }), 'Removing the project');
}

/** True when the site has at least one service project. Asked as the app: it only decides whether to offer a sample project. */
export async function hasServiceDesk(): Promise<boolean> {
  try {
    const res = await api.asApp().requestJira(route`/rest/servicedeskapi/servicedesk?limit=1`);
    if (!res.ok) return false;
    return (((await res.json()) as any).values ?? []).length > 0;
  } catch {
    return false;
  }
}

/** The projects the person can add work to, service projects first: the first one is the picker's default. */
export async function listProjects(): Promise<{ key: string; name: string }[]> {
  const read = async (path: ReturnType<typeof route>): Promise<{ key: string; name: string }[]> => {
    const j: any = await (await must(await who().requestJira(path), 'Listing projects')).json();
    return (j.values ?? []).map((p: any) => ({ key: p.key, name: p.name }));
  };
  const [service, all] = await Promise.all([
    read(route`/rest/api/3/project/search?maxResults=50&action=create&typeKey=service_desk`),
    read(route`/rest/api/3/project/search?maxResults=50&action=create`),
  ]);
  return [...service, ...all.filter((p) => !service.some((s) => s.key === p.key))];
}

/**
 * Reads a property as the app, for the customer's own page only. The customer's right to see the request is checked as the customer first
 * (`canSeeServiceRequest`), and the page shows a short list of customer-safe fields, never the stored result itself.
 */
export async function getPropertyAsApp<T>(key: string, prop: string): Promise<T | null> {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${key}/properties/${prop}`);
  if (res.status === 404) return null;
  await must(res, 'Reading a property');
  return ((await res.json()) as any).value as T;
}

export async function canSeeServiceRequest(key: string): Promise<boolean> {
  const res = await api.asUser().requestJira(route`/rest/servicedeskapi/request/${key}`);
  return res.ok;
}

export async function projectLead(projectKey: string): Promise<{ accountId: string; displayName: string } | null> {
  const res = await who().requestJira(route`/rest/api/3/project/${projectKey}?expand=lead`);
  if (!res.ok) return null;
  const j: any = await res.json();
  return j.lead?.accountId ? { accountId: j.lead.accountId, displayName: j.lead.displayName ?? 'the project lead' } : null;
}

export async function teamworkGraph(query: string, variables: Record<string, unknown>): Promise<any> {
  // The gateway wants the operation name here as well as in the query text.
  const res = await who().requestTeamworkGraph(query, variables, query.match(/(?:query|mutation)\s+(\w+)/)?.[1]);
  const j: any = await res.json();
  if (!res.ok || j.errors?.length) throw new Error(j.errors?.[0]?.message ?? `the graph answered ${res.status}`);
  return j.data;
}

export async function attachmentMeta(id: string): Promise<{ fileName: string; size: number } | null> {
  const res = await who().requestJira(route`/rest/api/3/attachment/${id}`);
  if (!res.ok) return null;
  const j: any = await res.json();
  return { fileName: j.filename, size: j.size };
}

export async function isAdmin(): Promise<boolean> {
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
    if (!res.ok) return false;
    return !!((await res.json()) as any).permissions?.ADMINISTER?.havePermission;
  } catch {
    return false;
  }
}

/** Whether the person has a project permission, such as ADMINISTER_PROJECTS or BROWSE_PROJECTS. Checked as the person, every call. */
export async function hasProjectPermission(projectKey: string, permission: string): Promise<boolean> {
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=${permission}`);
    if (!res.ok) return false;
    return !!((await res.json()) as any).permissions?.[permission]?.havePermission;
  } catch {
    return false;
  }
}

/**
 * A stored property of the same customer's other requests in this project, the newest 50. The search is built from this request's own
 * reporter, so another customer's request cannot come back. It stays inside one project, whose agents already see its requests.
 */
export async function sameCustomerRequests(projectKey: string, reporterId: string, exceptKey: string, property: string): Promise<{ key: string; value: unknown }[]> {
  if (!/^[0-9a-zA-Z:_-]{3,128}$/.test(reporterId) || !/^[A-Z][A-Z0-9_]+$/.test(projectKey) || !/^[A-Z][A-Z0-9_]+-[0-9]+$/.test(exceptKey)) return [];
  const res = await who().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ jql: `project = "${projectKey}" AND reporter = "${reporterId}" AND key != "${exceptKey}" ORDER BY created DESC`, fields: ['created'], properties: [property], maxResults: 50 }),
  });
  if (!res.ok) return [];
  const j: any = await res.json();
  return (j.issues ?? []).flatMap((i: any) => (i.properties?.[property] ? [{ key: i.key as string, value: i.properties[property] }] : []));
}

/** The project's open work items with the app's own results on them, in one search. Only what the person may see. */
export async function openRequests(projectKey: string, properties: string[]): Promise<{ key: string; summary: string; created: string; files?: number; properties: Record<string, unknown> }[]> {
  if (!/^[A-Z][A-Z0-9_]+$/.test(projectKey)) return [];
  const out: { key: string; summary: string; created: string; files?: number; properties: Record<string, unknown> }[] = [];
  let next: string | undefined;
  for (let page = 0; page < 3; page++) {
    const res = await who().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ jql: `project = "${projectKey}" AND statusCategory != Done ORDER BY created ASC`, fields: ['summary', 'created', 'attachment'], properties, maxResults: 100, ...(next ? { nextPageToken: next } : {}) }),
    });
    if (!res.ok) break;
    const j: any = await res.json();
    out.push(...(j.issues ?? []).map((i: any) => ({ key: i.key, summary: i.fields?.summary ?? '', created: i.fields?.created ?? '', files: Array.isArray(i.fields?.attachment) ? i.fields.attachment.length : undefined, properties: i.properties ?? {} })));
    next = j.nextPageToken;
    if (!next) break;
  }
  return out;
}

/** True when the project holds any request but this one. An answer that cannot be had counts as true: then nothing more is removed. */
export async function projectHasOtherRequests(projectKey: string, exceptKey: string): Promise<boolean> {
  const res = await who().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ jql: `project = "${projectKey}" AND key != "${exceptKey}"`, fields: ['created'], maxResults: 1 }),
  });
  if (!res.ok) return true;
  return (((await res.json()) as any).issues ?? []).length > 0;
}

/**
 * The files of a request that the person looking may see, id to name. Asked as them, so a file kept internal is not among
 * them. A list that cannot be read gives nothing.
 */
export async function customerFiles(key: string): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  for (let start = 0; start < 200; start += 50) {
    const res = await who().requestJira(route`/rest/servicedeskapi/request/${key}/attachment?start=${String(start)}&limit=50`, { headers: { Accept: 'application/json' } });
    if (!res.ok) break;
    const j: any = await res.json();
    for (const a of j.values ?? []) {
      const id = String(a?._links?.jiraRest ?? a?._links?.content ?? '').match(/attachment\/(?:content\/)?(\d+)/)?.[1];
      if (id) files.set(id, String(a?.filename ?? ''));
    }
    if (j.isLastPage !== false) break;
  }
  return files;
}
