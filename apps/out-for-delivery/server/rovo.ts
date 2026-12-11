// The Rovo actions and MCP tools. They read the same records as the screens and pass every write through the same
// rules. A refusal is one plain sentence in the app's own words. No text from an outside page is passed as an instruction:
// titles are cut and given as data.
import {
  parseLink, linkIn, linkHidden, routeView, stopLabel, installLine, rhythmLine, oddsLine, adviceOf, shownVerdict, checkNote, fmtDay, ReadError, FAIR_USE_READS,
  type Route, type Rhythm, type Odds, type Stop,
} from '@cg/engine-out-for-delivery';
import { toolResult } from '@cg/kit';

export interface Tracked { link: string; wake: boolean; route: Route | null }
export interface Deps {
  /** the route of a public link, read or reused; throws ReadError */
  lookUp(link: string): Promise<{ route: Route; rhythm: Rhythm | null; odds: Odds | null }>;
  /** what a work item tracks, as the person sees it: null when they cannot see it */
  trackedOn(issueKey: string): Promise<Tracked[] | null>;
  /** tracked fixes that arrived in the last 7 days, on work items the person can see */
  arrivedThisWeek(): Promise<{ issueKey: string; route: Route }[]>;
  track(i: { issueKey: string; link: string; wakeAt: Stop }): Promise<{ ok: boolean; message: string }>;
  untrack(i: { issueKey: string; link: string }): Promise<{ ok: boolean; message: string }>;
  wakeNow(i: { issueKey: string; link: string }): Promise<{ ok: boolean; message: string }>;
  /** a comment as the person */
  postComment(issueKey: string, text: string): Promise<void>;
  now(): Date;
  /** past the site's monthly fair use: the answer is the last good read */
  overCap?(): Promise<boolean>;
}

const str = (v: unknown, max = 300) => String(v ?? '').trim().slice(0, max);
const keyOf = (v: unknown) => str(v, 40).toUpperCase();
const NOT_PUBLIC = 'Not read. Only public links can be read.';
// Rovo gave the action "<redacted URL>" in place of a link card's address (production, 10 Dec 2026)
const HIDDEN = 'Not read. The chat hid the link. Type it as owner/repo issue N, for example: pydantic/pydantic issue 13993.';
const sources = (r: Route) => {
  const s: { label: string; url?: string }[] = [{ label: 'The upstream item', url: r.url }];
  if (r.released) s.push({ label: `Release ${r.released.tag}`, url: r.released.url });
  if (r.registry) s.push({ label: `${r.registry.name} ${r.registry.version} on the registry`, url: r.registry.url });
  return s;
};
function stops(r: Route, now: Date) {
  return routeView(r, { presentation: false, now }).stops.map((s) => ({ stop: s.label, date: s.date || 'not yet', ...(s.detail ? { detail: s.detail } : {}) }));
}
const capped = async (d: Deps) => ((await d.overCap?.()) ? { couldNotRead: `${FAIR_USE_READS} This is the last good read.` } : {});
async function read(d: Deps, link: unknown) {
  // the link may come as a card, a markdown link or a whole message (production, 10 Dec 2026): linkIn finds it
  const l = linkIn(str(link, 2000));
  if (!l && linkHidden(link)) return { hidden: true as const };
  if (!l) {
    // what came in, so a shape that is still not read can be seen in the app's log (a link is public; capped)
    console.log(`rovo link not read: ${JSON.stringify(str(link, 200))}`);
    return null;
  }
  try { return await d.lookUp(l); } catch (e) {
    if (e instanceof ReadError && (e.kind === 'private' || e.kind === 'bad-link')) return null;
    // rule 88: a number that does not exist in a public project
    if (e instanceof ReadError && e.kind === 'missing') return { missing: e.message };
    throw e;
  }
}

export async function whereIsTheFix(d: Deps, input: { link?: unknown }): Promise<string> {
  const got = await read(d, input.link);
  if (!got) return NOT_PUBLIC;
  if ('hidden' in got) return HIDDEN;
  if ('missing' in got) return `Not read. ${got.missing}`;
  const r = got.route;
  return toolResult({
    title: r.title.slice(0, 200),
    stop: stopLabel(r.stop, r.end),
    stops: stops(r, d.now()),
    // rule 89: a fix that shipped only as a copy on another release line is said in its own field
    ...(r.released?.how === 'notes' ? { copied: `The fix was merged on another branch and copied into ${r.released.tag}. Say this in the answer.` } : {}),
    notes: r.notes.slice(0, 4),
    install: installLine(r),
    readAt: r.readAt,
    ...(r.couldNotRead ? { couldNotRead: `${r.couldNotRead} This is the last good read.` } : {}),
    ...(await capped(d)),
  }, sources(r));
}

export async function waitOrWorkAround(d: Deps, input: { link?: unknown }): Promise<string> {
  const got = await read(d, input.link);
  if (!got) return NOT_PUBLIC;
  if ('hidden' in got) return HIDDEN;
  if ('missing' in got) return `Not read. ${got.missing}`;
  const r = got.route;
  const age = r.reportedAt ? Math.floor((d.now().getTime() - Date.parse(r.reportedAt)) / 864e5) : 0;
  // the same verdict as the card on the page and the panel
  const ad = adviceOf(r, { rhythm: got.rhythm, odds: got.odds, now: d.now() });
  const verdict = ad ? shownVerdict(ad, !!r.end) : 'Not sure';
  const advice = ad ? `${verdict}. ${ad.why.join(' ')}` : 'Not sure. Nothing is known yet.';
  return toolResult({
    stop: stopLabel(r.stop, r.end),
    verdict,
    advice,
    when: r.stop === 'fixed' && !r.end ? rhythmLine(got.rhythm) : null,
    odds: r.stop === 'reported' && !r.end ? oddsLine(got.odds, age) : null,
    readAt: r.readAt,
    ...(r.couldNotRead ? { couldNotRead: `${r.couldNotRead} This is the last good read.` } : {}),
    ...(await capped(d)),
  }, sources(r));
}

export async function trackingForWorkItem(d: Deps, input: { issueKey?: unknown }): Promise<string> {
  const key = keyOf(input.issueKey);
  const list = key ? await d.trackedOn(key) : null;
  if (!list) return `Not read. You cannot see ${key || 'that work item'}, or it does not exist.`;
  return toolResult({
    workItem: key,
    tracked: list.map((t) => ({ link: t.link, stop: t.route ? stopLabel(t.route.stop, t.route.end) : 'not read yet', wakes: t.wake, ...(t.route ? { readAt: t.route.readAt } : {}) })),
    ...(await capped(d)),
  }, list.map((t) => ({ label: 'Upstream item', url: t.link })));
}

export async function fixesReady(d: Deps, _input: unknown): Promise<string> {
  const list = await d.arrivedThisWeek();
  const line = list.length ? `${list.length} ${list.length === 1 ? 'fix' : 'fixes'} arrived this week.` : 'Nothing tracked arrived this week.';
  return toolResult({
    line,
    ...(await capped(d)),
    arrived: list.slice(0, 30).map(({ issueKey, route: r }) => ({
      workItem: issueKey,
      version: r.registry ? `${r.registry.name} ${r.registry.version}` : r.released?.tag ?? null,
      arrived: fmtDay(r.registry?.at ?? r.released?.at),
      install: installLine(r),
      link: r.url,
    })),
  }, list.slice(0, 30).map(({ route: r }) => ({ label: 'Upstream item', url: r.url })));
}

const WAKE_STOPS: Stop[] = ['fixed', 'released', 'registry'];
export async function startTracking(d: Deps, input: { issueKey?: unknown; link?: unknown; wakeAt?: unknown }): Promise<string> {
  const wakeAt = (str(input.wakeAt, 20).toLowerCase() || 'registry') as Stop;
  if (!WAKE_STOPS.includes(wakeAt)) return 'Not tracked. Wake at one of: fixed, released, registry.';
  return (await d.track({ issueKey: keyOf(input.issueKey), link: linkIn(str(input.link, 2000)) ?? str(input.link, 500), wakeAt })).message;
}
export async function stopTracking(d: Deps, input: { issueKey?: unknown; link?: unknown }): Promise<string> {
  return (await d.untrack({ issueKey: keyOf(input.issueKey), link: linkIn(str(input.link, 2000)) ?? str(input.link, 500) })).message;
}
export async function wakeNowAction(d: Deps, input: { issueKey?: unknown; link?: unknown }): Promise<string> {
  return (await d.wakeNow({ issueKey: keyOf(input.issueKey), link: linkIn(str(input.link, 2000)) ?? str(input.link, 500) })).message;
}

/** A note for a work item, checked against the record: a version, date or stop the record does not hold is refused. */
export async function postTrackingNote(d: Deps, input: { issueKey?: unknown; link?: unknown; text?: unknown }): Promise<string> {
  const key = keyOf(input.issueKey);
  const text = str(input.text, 1500);
  if (!text) return 'Not posted. The note is empty.';
  const list = key ? await d.trackedOn(key) : null;
  if (!list) return `Not posted. You cannot see ${key || 'that work item'}, or it does not exist.`;
  const t = parseLink(linkIn(str(input.link, 2000)) ?? '');
  const tracked = t ? list.find((x) => parseLink(x.link) && JSON.stringify(parseLink(x.link)) === JSON.stringify(t)) : undefined;
  if (!tracked) return `Not posted. ${key} does not track that link.`;
  const route = tracked.route ?? (await d.lookUp(tracked.link)).route;
  const c = checkNote(text, route);
  if (!c.ok) return c.text;
  await d.postComment(key, text);
  return `Posted on ${key}.`;
}
