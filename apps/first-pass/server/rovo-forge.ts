// The Forge side of the Rovo actions and MCP tools: every call runs as the person who asks (asUser), never as the app.
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import * as A from './rovo';
import { fromServer } from '../static/desk/src/model';
import { charge, fairUse, FAIR_USE_MESSAGE } from '../src/fairuse.js';

const NAMES = ['answers', 'rejections', 'facts', 'links', 'settings', 'notes'];
async function jira(method: string, rt: ReturnType<typeof route>, body?: unknown): Promise<{ ok: boolean; status: number; json: any }> {
  const res = await api.asUser().requestJira(rt, { method, headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not json */ }
  return { ok: res.ok, status: res.status, json };
}

const toItem = (i: any) => ({
  key: i.key as string, summary: i.fields.summary as string,
  tags: ((i.fields.labels ?? []) as string[]).filter((l) => l.startsWith('si-')).map((l) => l.slice(3)),
  done: i.fields.status?.statusCategory?.key === 'done',
  resolvedAt: i.fields.resolutiondate ? new Date(i.fields.resolutiondate).toISOString() : undefined,
  version: (i.fields.fixVersions?.[0]?.name ?? '') as string,
  versions: ((i.fields.fixVersions ?? []) as { name: string }[]).map((v) => v.name),
});

export const deps: A.Deps = {
  canSee: async (p) => (await jira('GET', route`/rest/api/3/project/${p}`)).ok,
  canEdit: async (p) => !!(await jira('GET', route`/rest/api/3/mypermissions?projectKey=${p}&permissions=EDIT_ISSUES`)).json?.permissions?.EDIT_ISSUES?.havePermission,
  state: async (p) => {
    const raw: Record<string, unknown> = {};
    for (const n of NAMES) raw[n] = await kvs.get(`fp:${p}:${n}`);
    return fromServer(raw);
  },
  // every page, so a finished item far down the list is not "not found"
  items: async (p) => {
    const out: ReturnType<typeof toItem>[] = [];
    let token: string | undefined;
    for (let page = 0; page < 20; page++) {
      const r = await jira('POST', route`/rest/api/3/search/jql`, { jql: `project = "${p.replace(/[^A-Z0-9_]/g, '')}" AND fixVersion is not EMPTY ORDER BY created DESC`, fields: ['summary', 'labels', 'status', 'resolutiondate', 'fixVersions'], maxResults: 100, ...(token ? { nextPageToken: token } : {}) });
      out.push(...((r.json?.issues ?? []) as any[]).map(toItem));
      token = r.json?.nextPageToken;
      if (!token || !r.json?.issues?.length) break;
    }
    return out;
  },
  saveRejections: async (p, list) => { await kvs.set(`fp:${p}:rejections`, list); },
  labelsOf: async (k) => {
    const r = await jira('GET', route`/rest/api/3/issue/${k}?fields=labels`);
    return r.ok ? ((r.json?.fields?.labels ?? []) as string[]) : null;
  },
  lastProject: async () => (((await kvs.get('fp:lastProject')) ?? (await kvs.get('fp:sampleProject'))) as { key?: string } | undefined)?.key ?? null,
  // version 2 of the issue API gives the description as plain text
  workItem: async (k) => {
    const r = await jira('GET', route`/rest/api/2/issue/${k}?fields=summary,description,labels`);
    return r.ok ? { summary: String(r.json?.fields?.summary ?? ''), description: String(r.json?.fields?.description ?? ''), labels: (r.json?.fields?.labels ?? []) as string[] } : null;
  },
  addLabels: async (k, labels) => {
    const r = await jira('PUT', route`/rest/api/3/issue/${k}`, { update: { labels: labels.map((l) => ({ add: l })) } });
    if (!r.ok) throw new Error(`the work tracker refused the labels (${r.status})`);
  },
  today: () => new Date().toISOString().slice(0, 10),
};

/** An action never throws into the chat: a failure is a plain sentence. */
const wrap = (fn: (d: A.Deps, input: any) => Promise<string>, write: boolean) => async (payload: any) => {
  const t0 = Date.now();
  const failed = write ? 'Not saved' : 'Not read';
  try {
    if (!(await fairUse()).ok) return `${failed}. ${FAIR_USE_MESSAGE}`;
    return await fn(deps, payload ?? {});
  } catch (e) {
    return `${failed}. ${String((e as Error).message ?? e).slice(0, 200)}.`;
  } finally {
    await charge(t0);
  }
};

export const proposeStoreImpactAction = wrap(A.proposeStoreImpact, true);
export const fileRejectionAction = wrap(A.fileRejection, true);
export const draftReviewerReplyAction = wrap(A.draftReviewerReply, false);
export const checkReviewNotesAction = wrap(A.checkReviewNotes, false);
export const storeImpactForChangeAction = wrap(A.storeImpactForChange, false);
export const releaseReadinessAction = wrap(A.releaseReadiness, false);
export const pastRejectionsAction = wrap(A.pastRejections, false);
export const declarationStatusAction = wrap(A.declarationStatus, false);
