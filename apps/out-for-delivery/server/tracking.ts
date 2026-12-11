// Tracking on work items: who may track, the store, one read per upstream item, and the wake. Jira, storage and the
// route reader come in as ports, so the rules here are tested against fakes (test/tracking.test.ts).
import {
  parseLink, targetKey, targetUrl, findLinks, decideWake, workaroundLines, markWoken, reachedWake, notYet, stopLabel, ReadError,
  STOPS, MAX_LINKS_PER_ITEM, type Route, type Target, type Tracker, type Stop,
} from '@cg/engine-out-for-delivery';
import { createHash } from 'node:crypto';

export interface Item { id: string; key: string; summary: string; done: boolean; projectKey: string; assignee: string | null; /** a comment here may reach a customer */ service?: boolean }
export interface Settings { moveTo: Record<string, string> }
export interface TrackerRec extends Tracker { issueId: string; issueKey: string; link: string }

export interface Ports {
  kv: {
    get(k: string): Promise<any>; set(k: string, v: any): Promise<void>; delete(k: string): Promise<void>;
    /** one atomic write that fails when the key exists (Forge storage keyPolicy FAIL_IF_EXISTS); true when this call wrote it */
    setIfAbsent?(k: string, v: any): Promise<boolean>;
  };
  /** read the upstream item now (a failed read gives the last good route with `couldNotRead` set) */
  route(t: Target): Promise<{ route: Route }>;
  /** the last stored route, with no read */
  stored(key: string): Promise<{ route: Route } | null>;
  /** the work item as the person sees it: null when they cannot see it */
  itemAsPerson(issueKey: string): Promise<Item | null>;
  itemAsApp(issueIdOrKey: string): Promise<Item | null>;
  /** may the person edit the work item? Asked as the person (the wake later writes as the app) */
  canEdit(issueId: string): Promise<boolean>;
  /** may this account, which wrote a piece of the text, edit the work item? Asked as the app */
  writerMayEdit(accountId: string, issueId: string): Promise<boolean>;
  /** `internal`: a note the team sees and a customer does not */
  comment(issueId: string, text: string, mention: string | null, internal?: boolean): Promise<void>;
  /** The work item's summary, description and newest comments, for the workaround lines of a wake (rule 43). */
  itemText?(issueId: string): Promise<string>;
  unflag(issueId: string): Promise<void>;
  move(issueId: string, status: string): Promise<boolean>;
  setField(issueId: string, value: string | null): Promise<void>;
  settings(): Promise<Settings>;
  now(): Date;
  /** a short wait between a claim and its check; none in tests */
  pause?(): Promise<void>;
  /** keeps an account id on the list the weekly personal data report reads (security rule 4) */
  remember?(accountId: string): Promise<void>;
}

export type Result = { ok: boolean; message: string; woke?: boolean; tracker?: TrackerRec };

const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 40);
const trkKey = (issueId: string) => `od:trk:${issueId}`;
const watchKey = (key: string) => `od:watch:${hash(key)}`;
const claimKey = (issueId: string, key: string, fix: string) => `od:claim:${issueId}:${hash(`${key}#${fix}`)}`;
const fieldKey = (issueId: string) => `od:fv:${issueId}`;
const TARGETS = 'od:targets';
const PUBLIC_ONLY = 'Not tracked. Only public links can be tracked.';
/** Anything but a clear yes is a no: a check that fails refuses. */
const mayEdit = (p: Ports, item: Item) => Promise.resolve().then(() => p.canEdit(item.id)).then((yes) => yes === true, () => false);
const needsEdit = (word: string, key: string): Result => ({ ok: false, message: `${word}. You need the right to edit ${key}.` });

interface Watch { key: string; link: string; issues: string[] }

export const fieldValue = (r: Route): string => stopLabel(r.stop, r.end);

export async function trackersOn(p: Ports, issueId: string): Promise<TrackerRec[]> {
  return ((await p.kv.get(trkKey(issueId))) ?? []) as TrackerRec[];
}
async function saveTrackers(p: Ports, issueId: string, list: TrackerRec[]) {
  if (list.length) await p.kv.set(trkKey(issueId), list); else await p.kv.delete(trkKey(issueId));
}
export async function targets(p: Ports): Promise<string[]> {
  return ((await p.kv.get(TARGETS)) ?? []) as string[];
}
async function watchOf(p: Ports, key: string): Promise<Watch | null> {
  return ((await p.kv.get(watchKey(key))) as Watch | undefined) ?? null;
}
async function addWatch(p: Ports, key: string, link: string, issueId: string) {
  const w = (await watchOf(p, key)) ?? { key, link, issues: [] };
  if (!w.issues.includes(issueId)) w.issues.push(issueId);
  await p.kv.set(watchKey(key), w);
  const all = await targets(p);
  if (!all.includes(key)) await p.kv.set(TARGETS, [...all, key]);
}
async function dropWatch(p: Ports, key: string, issueId: string) {
  const w = await watchOf(p, key);
  if (!w) return;
  w.issues = w.issues.filter((i) => i !== issueId);
  if (w.issues.length) { await p.kv.set(watchKey(key), w); return; }
  await p.kv.delete(watchKey(key));
  await p.kv.set(TARGETS, (await targets(p)).filter((k) => k !== key));
}

/** Every tracker on the site, by upstream item. */
export async function allTrackers(p: Ports): Promise<TrackerRec[]> {
  const out: TrackerRec[] = [];
  for (const key of await targets(p)) {
    const w = await watchOf(p, key);
    for (const id of w?.issues ?? []) out.push(...(await trackersOn(p, id)).filter((t) => t.key === key));
  }
  return out;
}

/** The claim that makes one comment per fix even when checks run at once (rule 12): one atomic write that fails if the
 * key exists, so exactly one caller wins. The claim stays as the record. A store without atomic writes falls back to
 * write then read back, which is best effort. */
async function claim(p: Ports, k: string): Promise<boolean> {
  const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  if (p.kv.setIfAbsent) return p.kv.setIfAbsent(k, token);
  if (await p.kv.get(k)) return false;
  await p.kv.set(k, token);
  if (p.pause) await p.pause(); else await new Promise((r) => setTimeout(r, 0));
  return (await p.kv.get(k)) === token;
}

/** The field shows the stop of what the work item waits for: the waking tracker furthest from arriving. */
async function refreshField(p: Ports, issueId: string, fresh?: { key: string; route: Route }) {
  const list = await trackersOn(p, issueId);
  let pick: Route | null = null;
  let pickWakes = false;
  for (const t of list) {
    const r = fresh && fresh.key === t.key ? fresh.route : (await p.stored(t.key))?.route;
    if (!r) continue;
    const behind = !pick || (t.wake && !pickWakes) || (t.wake === pickWakes && STOPS.indexOf(r.stop) < STOPS.indexOf(pick.stop));
    if (behind) { pick = r; pickWakes = t.wake; }
  }
  const value = pick ? fieldValue(pick) : null;
  if ((await p.kv.get(fieldKey(issueId))) === (value ?? '')) return;
  await p.setField(issueId, value);
  await p.kv.set(fieldKey(issueId), value ?? '');
}

/** Wake one work item for one tracker, if the rule says so. Returns whether it woke. */
async function wakeOne(p: Ports, t: TrackerRec, r: Route, force = false): Promise<boolean> {
  const item = await p.itemAsApp(t.issueId);
  if (!item) return false;
  const settings = await p.settings();
  const first = decideWake(force ? { ...t, wake: true } : t, r, { done: item.done }, { moveTo: settings.moveTo[item.projectKey] ?? null });
  if (!first.act) return false;
  // rule 43: read the work item only when it will wake, and quote the workaround lines it names
  const workarounds = p.itemText ? workaroundLines(await p.itemText(t.issueId).catch(() => '')) : [];
  const d = workarounds.length ? decideWake(force ? { ...t, wake: true } : t, r, { done: item.done }, { moveTo: settings.moveTo[item.projectKey] ?? null, workarounds }) : first;
  if (!d.act) return false;
  if (!(await claim(p, claimKey(t.issueId, t.key, d.fixId)))) return false;
  const list = await trackersOn(p, t.issueId);
  await saveTrackers(p, t.issueId, list.map((x) => (x.key === t.key ? { ...x, ...markWoken(x, r, p.now()), wake: x.wake || force } : x)));
  // the app never starts a customer facing message by itself: on a service project the wake is an internal note
  await p.comment(t.issueId, d.comment, item.assignee, !!item.service);
  if (d.removeFlag) await p.unflag(t.issueId).catch(() => {});
  if (d.moveTo) await p.move(t.issueId, d.moveTo).catch(() => false);
  return true;
}

export async function track(p: Ports, input: { issueKey: string; link: string; by: string; wake?: boolean; wakeAt?: Stop }): Promise<Result> {
  const t = parseLink(String(input.link ?? ''));
  if (!t) return { ok: false, message: PUBLIC_ONLY };
  const key = String(input.issueKey ?? '').trim().toUpperCase();
  const item = key ? await p.itemAsPerson(key) : null;
  if (!item) return { ok: false, message: `Not tracked. You cannot see ${key || 'that work item'}, or it does not exist.` };
  if (!(await mayEdit(p, item))) return needsEdit('Not tracked', item.key);
  const held = await trackersOn(p, item.id);
  if (held.length >= MAX_LINKS_PER_ITEM && !held.some((x) => x.key === targetKey(t))) {
    return { ok: false, message: `Not tracked. ${item.key} already tracks ${MAX_LINKS_PER_ITEM} links, the most it can. Stop one first.` };
  }
  let route: Route;
  try {
    route = (await p.route(t)).route;
  } catch (e) {
    if (e instanceof ReadError && (e.kind === 'private' || e.kind === 'bad-link')) return { ok: false, message: PUBLIC_ONLY };
    return { ok: false, message: `Not tracked. ${String((e as Error).message ?? e).slice(0, 200)}` };
  }
  const k = targetKey(t);
  const list = await trackersOn(p, item.id);
  const old = list.find((x) => x.key === k);
  const rec: TrackerRec = {
    key: k, workItem: item.key, issueId: item.id, issueKey: item.key, link: targetUrl(t),
    wake: input.wake ?? true, wakeAt: input.wakeAt ?? 'registry', createdAt: old?.createdAt ?? p.now().toISOString(), by: input.by,
    wokenFix: old?.wokenFix ?? null, wokenAt: old?.wokenAt ?? null,
  };
  await saveTrackers(p, item.id, [...list.filter((x) => x.key !== k), rec]);
  if (input.by && input.by !== 'app') await p.remember?.(input.by);
  await addWatch(p, k, rec.link, item.id);
  await refreshField(p, item.id, { key: k, route });
  const woke = route.couldNotRead ? false : await wakeOne(p, rec, route);
  const now = woke ? `It has arrived, so ${item.key} was woken now.` : rec.wake ? `Not yet: ${notYet(route).charAt(0).toLowerCase()}${notYet(route).slice(1)}` : 'Shown on the work item. It wakes nothing.';
  return { ok: true, message: `Tracked on ${item.key}. ${now}`, woke, tracker: rec };
}

export async function untrack(p: Ports, input: { issueKey: string; link: string; by: string }): Promise<Result> {
  const t = parseLink(String(input.link ?? ''));
  if (!t) return { ok: false, message: 'Not stopped. That is not a link this app tracks.' };
  const item = await p.itemAsPerson(String(input.issueKey ?? '').trim().toUpperCase());
  if (!item) return { ok: false, message: `Not stopped. You cannot see ${input.issueKey}, or it does not exist.` };
  if (!(await mayEdit(p, item))) return needsEdit('Not stopped', item.key);
  const k = targetKey(t);
  const list = await trackersOn(p, item.id);
  if (!list.some((x) => x.key === k)) return { ok: false, message: `Not stopped. ${item.key} does not track that link.` };
  await saveTrackers(p, item.id, list.filter((x) => x.key !== k));
  await dropWatch(p, k, item.id);
  await refreshField(p, item.id);
  return { ok: true, message: `Stopped tracking it on ${item.key}.` };
}

/** A work item deleted in Jira: its trackers go, and an upstream item nobody else waits on is no longer read. */
export async function forgetItem(p: Ports, issueId: string): Promise<number> {
  const list = await trackersOn(p, issueId);
  for (const t of list) await dropWatch(p, t.key, issueId);
  await p.kv.delete(trkKey(issueId));
  await p.kv.delete(`od:refused:${issueId}`);
  return list.length;
}

/** One check of one upstream item: one read, then each work item that tracks it (rule 22). */
export async function checkTarget(p: Ports, key: string): Promise<{ read: boolean; woke: number; items: number; route: Route | null }> {
  const w = await watchOf(p, key);
  const t = w ? parseLink(w.link) : null;
  if (!w || !t) return { read: false, woke: 0, items: 0, route: null };
  let route: Route;
  try { route = (await p.route(t)).route; } catch { return { read: true, woke: 0, items: w.issues.length, route: null }; }
  if (route.couldNotRead) return { read: true, woke: 0, items: w.issues.length, route };
  let woke = 0;
  for (const id of [...w.issues]) {
    const rec = (await trackersOn(p, id)).find((x) => x.key === key);
    if (!rec) continue;
    // deleted in Jira: forget it, so nothing is read or written for a work item that is gone
    if (!(await p.itemAsApp(id))) { await forgetItem(p, id); continue; }
    await refreshField(p, id, { key, route });
    if (await wakeOne(p, rec, route)) woke++;
  }
  return { read: true, woke, items: w.issues.length, route };
}

export async function wakeNow(p: Ports, input: { issueKey: string; link: string; by: string }): Promise<Result> {
  const t = parseLink(String(input.link ?? ''));
  if (!t) return { ok: false, message: 'Not woken. That is not a link this app tracks.' };
  const item = await p.itemAsPerson(String(input.issueKey ?? '').trim().toUpperCase());
  if (!item) return { ok: false, message: `Not woken. You cannot see ${input.issueKey}, or it does not exist.` };
  if (!(await mayEdit(p, item))) return needsEdit('Not woken', item.key);
  const rec = (await trackersOn(p, item.id)).find((x) => x.key === targetKey(t));
  if (!rec) return { ok: false, message: `Not woken. ${item.key} does not track that link.` };
  const r = (await p.stored(rec.key))?.route ?? (await p.route(t)).route;
  if (r.couldNotRead) return { ok: false, message: `Not woken. ${notYet(r)}` };
  if (r.end !== 'wontfix' && !reachedWake(rec, r)) return { ok: false, message: `Not woken. ${notYet(r)}` };
  if (!(await wakeOne(p, rec, r, true))) return { ok: false, message: 'Not woken. It was already woken for this fix.' };
  return { ok: true, message: `Woken. One comment on ${item.key} with the dates.`, woke: true };
}

/** One piece of a work item's text, and the accounts that wrote it as it stands. */
export interface Writing { text: string; by: string[] }
const refusedKey = (issueId: string) => `od:refused:${issueId}`;

/** Was a written link left untracked, and is it still not on the list? */
export async function refusedLink(p: Ports, issueId: string): Promise<boolean> {
  const left = ((await p.kv.get(refusedKey(issueId))) ?? []) as string[];
  if (!left.length) return false;
  const tracked = (await trackersOn(p, issueId)).map((t) => t.key);
  return left.some((k) => !tracked.includes(k));
}

/**
 * Links in work item text (from an event or an opened panel). "Blocked by" and the like start a wake; any other link is
 * only shown. A link counts only when everyone who wrote that piece of text may edit the work item, because the wake
 * later writes there as the app. No clear yes is a no. Jira is asked once for each writer, and only about new links.
 */
export async function noteLinks(p: Ports, issueId: string, writings: Writing[], by: string): Promise<number> {
  const item = await p.itemAsApp(issueId);
  if (!item) return 0;
  const tracked = new Set((await trackersOn(p, item.id)).map((t) => t.key));
  const asked = new Map<string, Promise<boolean>>();
  const mayWrite = (account: string) => {
    if (!asked.has(account)) asked.set(account, Promise.resolve().then(() => p.writerMayEdit(account, item.id)).then((yes) => yes === true, () => false));
    return asked.get(account)!;
  };
  const allowed = new Map<string, ReturnType<typeof findLinks>[number]>();
  const refused = new Set<string>();
  for (const w of writings) {
    const found = findLinks(w.text).filter((f) => !tracked.has(f.key));
    if (!found.length) continue;
    let ok = w.by.length > 0;
    for (const account of w.by) ok = ok && (await mayWrite(account));
    for (const f of found) {
      if (!ok) { refused.add(f.key); continue; }
      const had = allowed.get(f.key);
      allowed.set(f.key, { ...(had ?? f), wake: f.wake || !!had?.wake });
    }
  }
  const left = [...refused].filter((k) => !allowed.has(k));
  if (left.length) await p.kv.set(refusedKey(item.id), left.slice(0, 20)); else await p.kv.delete(refusedKey(item.id));
  let added = 0;
  for (const f of [...allowed.values()].slice(0, MAX_LINKS_PER_ITEM)) {
    const list = await trackersOn(p, item.id);
    if (list.some((x) => x.key === f.key)) continue;
    if (list.length >= MAX_LINKS_PER_ITEM) break;
    let route: Route | null = null;
    try { route = (await p.route(f.target)).route; } catch (e) {
      if (e instanceof ReadError && (e.kind === 'private' || e.kind === 'bad-link' || e.kind === 'missing')) continue;
    }
    const rec: TrackerRec = {
      key: f.key, workItem: item.key, issueId: item.id, issueKey: item.key, link: f.url, wake: f.wake, wakeAt: 'registry',
      createdAt: p.now().toISOString(), by, wokenFix: null, wokenAt: null,
    };
    await saveTrackers(p, item.id, [...list, rec]);
    if (by && by !== 'app') await p.remember?.(by);
    await addWatch(p, f.key, f.url, item.id);
    added++;
    if (route) {
      await refreshField(p, item.id, { key: f.key, route });
      if (!route.couldNotRead) await wakeOne(p, rec, route);
    }
  }
  return added;
}

/** A closed account: its id goes from every tracker that holds it (the weekly personal data report). */
export async function forgetAccount(p: Ports, accountId: string): Promise<number> {
  let n = 0;
  for (const key of await targets(p)) {
    for (const id of (await watchOf(p, key))?.issues ?? []) {
      const list = await trackersOn(p, id);
      if (!list.some((t) => t.by === accountId)) continue;
      await saveTrackers(p, id, list.map((t) => (t.by === accountId ? { ...t, by: 'removed' } : t)));
      n++;
    }
  }
  return n;
}
