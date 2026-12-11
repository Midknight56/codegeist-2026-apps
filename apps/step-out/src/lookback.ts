// The look back (plan 06 section 6.3): read the approvals of this quarter's requests and count the ones decided by a person with an open
// matching declaration. It reads and changes nothing. At most 500 requests a day, so one keeper cannot use the quota every site shares.
import { kvs } from '@forge/kvs';
import { declarationSentence, lookBack, parseApprovals, quarterOf, type ApprovalRecord, type Declaration } from '@cg/engine-step-out';
import { jira, route } from './jira';
import { allAccountIds, declsFor, getSettings } from './store';
import { PROP_COUNTERPARTY } from './panel';
import { namesOf } from './names';

const DAY_CAP = 500;
const today = () => new Date().toISOString().slice(0, 10);

/** The keys of the service projects this person sees, at most 100. Null when Jira could not say: then every project is searched. */
async function serviceProjects(): Promise<string[] | null> {
  const keys: string[] = [];
  for (let at = 0; at < 100; at += 50) {
    const r = await jira(route`/rest/api/3/project/search?typeKey=service_desk&startAt=${String(at)}&maxResults=50`);
    if (!r.ok) return null;
    const page = (await r.json()) as any;
    if (!Array.isArray(page.values)) return null;
    keys.push(...page.values.map((p: any) => String(p.key)));
    if (page.isLast !== false) break;
  }
  return keys;
}

export async function lookBackLive() {
  const day = today();
  const q = quarterOf(day);
  const settings = await getSettings();
  const usedKey = `lookback:${day}`;
  let used = ((await kvs.get(usedKey)) as number | undefined) ?? 0;
  if (used >= DAY_CAP) throw new Error(`The look back has read ${DAY_CAP} requests today. It reads at most that many a day. Try again tomorrow.`);

  const fields = ['summary', ...(settings.counterpartyFieldId ? [settings.counterpartyFieldId] : [])];
  // Requests changed this quarter, so one raised earlier and approved now is read too. Page by page, up to the day's limit.
  const issues: any[] = [];
  let next: string | undefined;
  // Approvals live in service projects, so only those are searched.
  const projects = await serviceProjects();
  const only = projects?.length ? `project in (${projects.map((k) => `"${k}"`).join(', ')}) AND ` : '';
  if (projects?.length !== 0) do {
    const res = await jira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ jql: `${only}updated >= "${q.start}" ORDER BY updated DESC`, fields, maxResults: Math.min(100, DAY_CAP - used - issues.length), ...(next ? { nextPageToken: next } : {}) }),
    });
    if (!res.ok) throw new Error(`Could not read the requests: HTTP ${res.status}`);
    const page = (await res.json()) as any;
    issues.push(...(page.issues ?? []));
    next = page.nextPageToken;
  } while (next && issues.length < DAY_CAP - used);

  const records: ApprovalRecord[] = [];
  const started = Date.now();
  let read = 0;
  let noVendor = 0;
  let i = 0;
  const worker = async () => {
    while (i < issues.length && Date.now() - started < 18000) {
      const issue = issues[i++];
      read++;
      const ar = await jira(route`/rest/servicedeskapi/request/${issue.key}/approval`);
      if (!ar.ok) continue; // not a service request, or not visible
      const approvals = await ar.json();
      if (!(approvals?.values ?? []).length) continue;
      let firm = '';
      const f = settings.counterpartyFieldId ? issue.fields?.[settings.counterpartyFieldId] : undefined;
      firm = typeof f === 'string' ? f : f?.value ?? f?.name ?? '';
      if (!firm) {
        const pr = await jira(route`/rest/api/3/issue/${issue.key}/properties/${PROP_COUNTERPARTY}`);
        if (pr.ok) firm = ((await pr.json()) as any).value ?? '';
      }
      if (firm) records.push(...parseApprovals(issue.key, firm, approvals));
      else noVendor++;
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  await kvs.set(usedKey, used + read);

  const decls: Declaration[] = [];
  for (const id of await allAccountIds()) decls.push(...(await declsFor(id)));
  const r = lookBack(records, decls, q, settings.rules);
  const names = await namesOf(r.flagged.map((f) => f.person));
  const flagged = r.flagged.map((f) => {
    const d = decls.find((x) => x.id === f.declarationId);
    return { ...f, name: names[f.person], declaration: d ? declarationSentence(d) : '' };
  });
  return { line: r.line, total: r.total, flaggedCount: r.flaggedCount, flagged, read, noVendor, capped: read < issues.length, noServiceProjects: projects?.length === 0, quarter: q };
}
