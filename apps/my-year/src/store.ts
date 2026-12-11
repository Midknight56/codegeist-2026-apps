import { DEFAULT_TEMPLATE } from '@cg/engine-my-year';
import { kvs, WhereConditions } from '@forge/kvs';
import type { Draft, Section } from '@cg/engine-my-year';

/**
 * A draft is personal data, saved under the person's own account id and under nobody else's.
 * Every key carries the account id, and every read takes the id from the request context, never from an input.
 */
const draftKey = (accountId: string) => `draft:${accountId}`;
const templateKey = (accountId: string) => `template:${accountId}`;
const cacheKey = (accountId: string) => `cache:${accountId}`;
const presentationKey = (accountId: string) => `presentation:${accountId}`;
const runsKey = (accountId: string, day: string) => `runs:${accountId}:${day}`;

export const MAX_RUNS_PER_DAY = 6;
/** Where a person's weekly reminder is kept: the one work item it hangs on. */
export const reminderKey = (accountId: string) => `remind:${accountId}`;

/** Every stored entry whose key starts with this, page by page. */
async function entries(prefix: string): Promise<{ key: string; value: unknown }[]> {
  const out: { key: string; value: unknown }[] = [];
  let cursor: string | undefined;
  do {
    let q = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
    if (cursor) q = q.cursor(cursor);
    const r = await q.getMany();
    out.push(...r.results);
    cursor = r.nextCursor;
  } while (cursor);
  return out;
}

export async function getDraft(accountId: string): Promise<Draft | null> {
  return ((await kvs.get(draftKey(accountId))) as Draft | undefined) ?? null;
}
/**
 * Saves the screen's sections over the stored ones. `base` is what the screen opened with: a section the person did not touch keeps
 * what is stored now, so the assistant's work saved meanwhile is not wiped. A section both changed keeps the person's words and is named.
 */
export async function mergeDraft(accountId: string, sections: Draft['sections'], base?: Draft['sections']): Promise<{ sections: Draft['sections']; clashed: string[] }> {
  const now = (await getDraft(accountId))?.sections ?? {};
  const merged: Draft['sections'] = { ...sections };
  const clashed: string[] = [];
  if (base) {
    for (const id of new Set([...Object.keys(now), ...Object.keys(sections)])) {
      const theirs = now[id] ?? '';
      const opened = base[id] ?? '';
      const mine = sections[id] ?? '';
      if (theirs === opened || theirs === mine) continue;
      if (mine === opened) merged[id] = theirs;
      else clashed.push(id);
    }
  }
  await saveDraft(accountId, { sections: merged });
  return { sections: merged, clashed };
}
export async function saveDraft(accountId: string, draft: Draft): Promise<void> {
  await kvs.set(draftKey(accountId), { ...draft, updatedAt: new Date().toISOString() });
}
/** The draft and the copy of the counted work. The form, the view and the day's run count stay. */
export async function deleteDraft(accountId: string): Promise<void> {
  await kvs.delete(draftKey(accountId));
  await kvs.delete(cacheKey(accountId));
}
export async function getTemplate(accountId: string): Promise<Section[] | null> {
  return ((await kvs.get(templateKey(accountId))) as Section[] | undefined) ?? null;
}
export async function saveTemplate(accountId: string, t: Section[]): Promise<void> {
  await touch(accountId);
  await kvs.set(templateKey(accountId), t);
}
export async function clearTemplate(accountId: string): Promise<void> {
  await kvs.delete(templateKey(accountId));
}
/** The form a site admin set for everyone. It holds questions only, nothing about a person. */
const COMPANY_FORM = 'form:company';
export async function getCompanyForm(): Promise<Section[] | null> {
  return ((await kvs.get(COMPANY_FORM)) as Section[] | undefined) ?? null;
}
export async function saveCompanyForm(t: Section[] | null): Promise<void> {
  if (t) await kvs.set(COMPANY_FORM, t);
  else await kvs.delete(COMPANY_FORM);
}
/** The person's own form, else the company's, else the default of ten sections. */
export async function formFor(accountId: string): Promise<Section[]> {
  return (await getTemplate(accountId)) ?? (await getCompanyForm()) ?? DEFAULT_TEMPLATE;
}

/** Six full runs a person a day, in code, so one person cannot use the quota every site shares. */
export async function takeRun(accountId: string, today: string): Promise<{ ok: boolean; used: number }> {
  const used = ((await kvs.get(runsKey(accountId, today))) as number | undefined) ?? 0;
  if (used >= MAX_RUNS_PER_DAY) return { ok: false, used };
  await kvs.set(runsKey(accountId, today), used + 1, { ttl: { unit: 'DAYS', value: 2 } });
  await touch(accountId);
  return { ok: true, used: used + 1 };
}

/**
 * The accounts that hold stored personal data, and the day each last used the app. This is what the weekly report to Atlassian lists
 * (F162 to F164) and what the 365 day expiry reads.
 */
export interface Held {
  id: string;
  lastOpened?: string;
}
/** One key for each account, so two people at the same moment never overwrite each other. */
const acctKey = (accountId: string) => `acct:${accountId}`;
export async function touch(accountId: string): Promise<void> {
  await kvs.set(acctKey(accountId), { lastOpened: new Date().toISOString() });
}
export async function heldAccounts(): Promise<Held[]> {
  const out = new Map<string, Held>();
  // The one list used before; still read so nobody stored then is left out.
  for (const h of ((await kvs.get('accounts')) as Held[] | undefined) ?? []) out.set(h.id, h);
  for (const e of await entries('acct:')) {
    const id = e.key.slice('acct:'.length);
    out.set(id, { id, lastOpened: (e.value as { lastOpened?: string }).lastOpened });
  }
  return [...out.values()];
}
/** Erases everything stored under one account: the draft, the form, the view, the ledger copy, the run counts and the account entry. */
export async function eraseAccount(accountId: string): Promise<void> {
  await kvs.delete(draftKey(accountId));
  await kvs.delete(templateKey(accountId));
  await kvs.delete(cacheKey(accountId));
  await kvs.delete(presentationKey(accountId));
  await kvs.delete(reminderKey(accountId));
  for (const e of await entries(`runs:${accountId}:`)) await kvs.delete(e.key);
  await kvs.delete(acctKey(accountId));
  const old = (await kvs.get('accounts')) as Held[] | undefined;
  if (old) await kvs.set('accounts', old.filter((a) => a.id !== accountId));
}

/** Presentation view, per person, off by default: plain words instead of outside names, and no sample words, for filming. */
export async function getPresentation(accountId: string): Promise<boolean> {
  return ((await kvs.get(presentationKey(accountId))) as boolean | undefined) === true;
}
export async function setPresentation(accountId: string, on: boolean): Promise<void> {
  await touch(accountId);
  await kvs.set(presentationKey(accountId), on);
}

/**
 * A copy of the person's ledger for ten minutes, so an agent can answer several questions in one conversation without reading all the work
 * again each time (a full read costs quota that every site shares, F130). It is under the person's own key, erased after ten minutes, and
 * erased with the draft. Nobody else can read it.
 */
export const CACHE_MINUTES = 10;
export async function getCachedLedger<T>(accountId: string, kind: string, nowMs = Date.now()): Promise<T | null> {
  const c = (await kvs.get(cacheKey(accountId))) as { at: number; kind: string; ledger: T } | undefined;
  if (!c) return null;
  if (nowMs - c.at > CACHE_MINUTES * 60000 || c.kind !== kind) {
    if (nowMs - c.at > CACHE_MINUTES * 60000) await kvs.delete(cacheKey(accountId));
    return null;
  }
  return c.ledger;
}
/** What the copy still held was counted as: its period name, and the tag it is stored under. */
export async function getLastCount(accountId: string, nowMs = Date.now()): Promise<{ kind: string; tag: string } | null> {
  const c = (await kvs.get(cacheKey(accountId))) as { at: number; kind: string } | undefined;
  return c && nowMs - c.at <= CACHE_MINUTES * 60000 ? { kind: c.kind.split(':')[0], tag: c.kind } : null;
}
export async function putCachedLedger<T>(accountId: string, kind: string, ledger: T, nowMs = Date.now()): Promise<void> {
  await touch(accountId);
  await kvs.set(cacheKey(accountId), { at: nowMs, kind, ledger }, { ttl: { unit: 'MINUTES', value: CACHE_MINUTES } });
}
/** The weekly run removes any ledger copy past its time, for a person who never came back. (The expiry above does it too, later.) */
export async function sweepCaches(nowMs = Date.now()): Promise<void> {
  for (const e of await entries('cache:')) if (nowMs - ((e.value as { at?: number }).at ?? 0) > CACHE_MINUTES * 60000) await kvs.delete(e.key);
}

/** Everyone who asked for the weekly reminder. */
export async function listReminders(): Promise<{ accountId: string; key: string }[]> {
  return (await entries('remind:')).map((e) => ({ accountId: e.key.slice('remind:'.length), key: String((e.value as { key?: string })?.key ?? '') }));
}
