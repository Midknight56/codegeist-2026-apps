// Jira calls. A screen, Rovo and MCP act as the person (asUser); the wake, events and the scheduler act as the app.
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { parseLink, targetKey } from '@cg/engine-out-for-delivery';
import { adf } from './adf';
import type { Item, Ports, Writing } from './tracking';
import { refresh, loadRecord } from './routes';

export type Who = 'user' | 'app';
type Rt = ReturnType<typeof route>;

export async function jira(who: Who, method: string, rt: Rt, body?: unknown): Promise<any> {
  const res = await (who === 'app' ? api.asApp() : api.asUser()).requestJira(rt, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not json */ }
  if (!res.ok) {
    const msg = json?.errorMessages?.join(' ') || (json?.errors && Object.values(json.errors).join(' ')) || text.slice(0, 200) || res.statusText;
    const err: Error & { status?: number } = new Error(`${method} answered ${res.status}: ${msg}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

export async function isAdmin(who: Who): Promise<boolean> {
  if (who === 'app') return true; // only the self check runs as the app
  const r = await jira('user', 'GET', route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  return !!r?.permissions?.ADMINISTER?.havePermission;
}
export async function requireAdmin(who: Who, what: string) {
  if (!(await isAdmin(who))) throw new Error(`Only a Jira administrator may ${what}.`);
}

/** May the person edit this work item? Asked as the person; no clear yes is a no. Only the self check runs as the app. */
export async function mayEdit(who: Who, issueId: string): Promise<boolean> {
  if (who === 'app') return true;
  try {
    const r = await jira('user', 'GET', route`/rest/api/3/mypermissions?issueId=${issueId}&permissions=EDIT_ISSUES`);
    return r?.permissions?.EDIT_ISSUES?.havePermission === true;
  } catch { return false; }
}

/**
 * May the account that wrote a piece of text edit this work item? Jira is asked as the app (POST permissions/check), and
 * no clear yes is a no. Only the self check writes as the app itself.
 */
export async function accountMayEdit(accountId: string, issueId: string): Promise<boolean> {
  if (!accountId || !/^\d+$/.test(issueId)) return false;
  try {
    const r = await jira('app', 'POST', route`/rest/api/3/permissions/check`, { accountId, projectPermissions: [{ permissions: ['EDIT_ISSUES'], issues: [Number(issueId)] }] });
    return (r?.projectPermissions ?? []).some((g: any) => g?.permission === 'EDIT_ISSUES' && (g.issues ?? []).map(Number).includes(Number(issueId)));
  } catch (e) {
    console.log(`writer check refused: ${String((e as Error).message).slice(0, 160)}`);
    return false;
  }
}

/**
 * Who wrote what: the title and the description belong to whoever last changed them (else the creator, who may be a
 * portal customer), and each of the newest comments to its author and its last editor.
 */
export function writingsOf(r: any): Writing[] {
  const ids = (...people: any[]) => [...new Set(people.map((x) => x?.accountId).filter(Boolean).map(String))];
  const changes = [...(r?.changelog?.histories ?? [])].sort((a: any, b: any) => String(b.created).localeCompare(String(a.created)));
  const writer = (field: string) => {
    const last = changes.find((h: any) => (h.items ?? []).some((i: any) => (i.fieldId ?? i.field) === field));
    return ids(last ? last.author : r?.fields?.creator);
  };
  return [
    { text: JSON.stringify(r?.fields?.summary ?? ''), by: writer('summary') },
    { text: JSON.stringify(r?.fields?.description ?? null), by: writer('description') },
    ...(r?.fields?.comment?.comments ?? []).slice(-20).map((c: any) => ({ text: JSON.stringify(c.body ?? null), by: ids(c.author, c.updateAuthor) })),
  ];
}
export async function itemWritings(issueId: string): Promise<Writing[]> {
  return writingsOf(await jira('app', 'GET', route`/rest/api/3/issue/${issueId}?fields=summary,description,comment,creator&expand=changelog`));
}

const FIELDS = 'summary,status,project,assignee';
/** Project types with no customers who see comments. Any other type, or none given, is taken to have them. */
const NO_CUSTOMERS = ['software', 'business', 'product_discovery'];
const hasCustomers = (project: any) => !NO_CUSTOMERS.includes(String(project?.projectTypeKey ?? ''));

const toItem = (r: any): Item => ({
  id: String(r.id), key: String(r.key), summary: String(r.fields?.summary ?? ''),
  done: r.fields?.status?.statusCategory?.key === 'done', projectKey: String(r.fields?.project?.key ?? ''), service: hasCustomers(r.fields?.project),
  assignee: r.fields?.assignee?.accountId ? String(r.fields.assignee.accountId) : null,
});
export async function item(who: Who, idOrKey: string): Promise<Item | null> {
  try { return toItem(await jira(who, 'GET', route`/rest/api/3/issue/${idOrKey}?fields=${FIELDS}`)); } catch (e) {
    if ((e as any).status === 404 || (e as any).status === 403 || (e as any).status === 401) return null;
    throw e;
  }
}
/** Of these work item ids, the ones the person can see (one search as the person). */
export async function visibleIds(ids: string[]): Promise<Map<string, Item>> {
  const out = new Map<string, Item>();
  for (let i = 0; i < ids.length; i += 100) {
    const part = ids.slice(i, i + 100).map((x) => x.replace(/[^0-9]/g, '')).filter(Boolean);
    if (!part.length) continue;
    const r = await jira('user', 'POST', route`/rest/api/3/search/jql`, { jql: `id in (${part.join(',')})`, fields: FIELDS.split(','), maxResults: 100 });
    for (const x of r?.issues ?? []) out.set(String(x.id), toItem(x));
  }
  return out;
}

/**
 * The text a wake may quote workaround lines from: the title, the description and the newest comments. Never a comment
 * shown to one role or group, and on a project with customers only a comment Jira says customers see (`jsdPublic`).
 */
export function quotableText(r: any): string {
  const customers = hasCustomers(r?.fields?.project);
  const comments = (r?.fields?.comment?.comments ?? []).filter((c: any) => !c?.visibility && (!customers || c?.jsdPublic === true)).slice(-20).map((c: any) => c.body);
  return JSON.stringify([r?.fields?.summary ?? '', r?.fields?.description ?? null, ...comments]);
}
export async function itemText(issueId: string): Promise<string> {
  return quotableText(await jira('app', 'GET', route`/rest/api/3/issue/${issueId}?fields=summary,description,comment,project`));
}

/**
 * A comment; `internal` makes it a note the team sees and a customer does not, with the comment property Jira's own
 * screens set (see SOURCES.md). If Jira's answer does not say the note is hidden from customers, it is removed at once.
 */
export async function comment(who: Who, issueId: string, text: string, mention: string | null = null, internal = false) {
  const made = await jira(who, 'POST', route`/rest/api/3/issue/${issueId}/comment`, {
    body: adf(text, mention), ...(internal ? { properties: [{ key: 'sd.public.comment', value: { internal: true } }] } : {}),
  });
  if (internal && made?.jsdPublic !== false) {
    console.log(`comment on ${issueId} did not stay internal, so it is removed`);
    await jira(who, 'DELETE', route`/rest/api/3/issue/${issueId}/comment/${String(made?.id)}`);
  }
}

export async function fieldIds(): Promise<{ flagged: string | null; upstream: string | null }> {
  const cached = (await kvs.get('od:fieldIds')) as { flagged: string | null; upstream: string | null; at: string } | undefined;
  if (cached && cached.upstream && Date.now() - Date.parse(cached.at) < 864e5) return cached;
  const all = (await jira('app', 'GET', route`/rest/api/3/field`)) as any[];
  const flagged = all.find((f) => f?.name === 'Flagged' && String(f?.schema?.custom ?? '').includes('multicheckboxes'))?.id ?? null;
  const upstream = all.find((f) => String(f?.schema?.custom ?? '').endsWith('/static/upstream-fix'))?.id ?? null;
  const out = { flagged, upstream, at: new Date().toISOString() };
  await kvs.set('od:fieldIds', out);
  return out;
}
export async function unflag(issueId: string) {
  const { flagged } = await fieldIds();
  if (!flagged) return;
  const r = await jira('app', 'GET', route`/rest/api/3/issue/${issueId}?fields=${flagged}`);
  const v = r?.fields?.[flagged];
  if (!v || (Array.isArray(v) && !v.length)) return;
  await jira('app', 'PUT', route`/rest/api/3/issue/${issueId}?notifyUsers=false`, { fields: { [flagged]: null } });
}
export async function move(issueId: string, status: string): Promise<boolean> {
  const r = await jira('app', 'GET', route`/rest/api/3/issue/${issueId}/transitions`);
  const t = (r?.transitions ?? []).find((x: any) => String(x?.to?.name ?? '').toLowerCase() === status.toLowerCase());
  if (!t) return false;
  await jira('app', 'POST', route`/rest/api/3/issue/${issueId}/transitions`, { transition: { id: t.id } });
  return true;
}
export async function setField(issueId: string, value: string | null) {
  const { upstream } = await fieldIds();
  if (!upstream) return;
  await jira('app', 'PUT', route`/rest/api/3/app/field/${upstream}/value`, { updates: [{ issueIds: [Number(issueId)], value }] });
}

export interface SiteSettings { moveTo: Record<string, string> }
export async function siteSettings(): Promise<SiteSettings> {
  return { moveTo: {}, ...(((await kvs.get('od:settings')) as SiteSettings | undefined) ?? {}) };
}

export const kvPort: Ports['kv'] = {
  get: async (k) => kvs.get(k),
  set: async (k, v) => { await kvs.set(k, v); },
  delete: async (k) => { await kvs.delete(k); },
  // Forge storage writes the key only if it is absent, in one step. When the write is refused and the key holds another
  // value, another check won. Any other failure is a real error and goes up.
  setIfAbsent: async (k, v) => {
    try { await kvs.set(k, v, { keyPolicy: 'FAIL_IF_EXISTS' }); return true; } catch (e) {
      const now = await kvs.get(k).catch(() => undefined);
      if (now !== undefined && now !== null) return false;
      throw e;
    }
  },
};

/** The ports for the tracking rules. `who` is the caller of screen and Rovo checks; the wake is always the app. */
export function ports(who: Who): Ports {
  return {
    kv: kvPort,
    route: async (t) => ({ route: (await refresh(t)).route }),
    stored: async (key) => { const r = await loadRecord(key); return r ? { route: r.route } : null; },
    itemAsPerson: (k) => item(who, k),
    itemAsApp: (k) => item('app', k),
    canEdit: (id) => mayEdit(who, id),
    writerMayEdit: accountMayEdit,
    itemText: (id) => itemText(id),
    comment: (id, text, mention, internal) => comment('app', id, text, mention, internal),
    unflag,
    move,
    setField,
    settings: siteSettings,
    now: () => new Date(),
    pause: () => new Promise((r) => setTimeout(r, 400)),
    remember: rememberAccount,
  };
}

export const keyOfLink = (link: string): string | null => { const t = parseLink(link); return t ? targetKey(t) : null; };

/** Remembers which accounts have something stored, so the weekly report covers them. */
export async function rememberAccount(accountId: string): Promise<void> {
  if (!accountId || accountId === 'app') return;
  const list = ((await kvs.get('od:accounts')) ?? []) as string[];
  if (!list.includes(accountId)) await kvs.set('od:accounts', [...list, accountId].slice(-5000));
}
