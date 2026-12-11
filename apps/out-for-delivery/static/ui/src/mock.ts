// A built in backend for pictures made with no Jira (`vite build --mode mock`). It shows the saved real reads of 9 Dec 2026
// through the same engine words the app uses. The work item keys are those the starter project makes (OFDS-1 to OFDS-3).
import { routeView, summaryLine, groupOf, arrivedAt, gadgetGroups, notYet, shownInstall } from '@cg/engine-out-for-delivery';
import SAVED from '../../../server/examples-saved.json';
// ?live: the gadget shows the answer the development site gave on 9 Dec 2026 for three real tracked work items
import LIVE_GADGET from '../../../server/gadget-live.json';
import LIVE_FIELD from '../../../server/field-screens-live.json';
// ?busy: 13 saved real reads shown together, as on a site that tracks many fixes; keys APP-1 to APP-13 are made for the picture
import BUSY from '../../../server/busy-saved.json';

const NOW = new Date((SAVED as any).readAt);
import { EXAMPLES } from '../../../server/examples-list';
const PLAIN = EXAMPLES.map((e) => e.plain);
const WHY = EXAMPLES.map((e) => e.why);
const q = new URLSearchParams(location.search);
let presentation = q.has('presentation');
const tracking = q.has('tracking');
const routes = (SAVED as any).routes as any[];
const H = ((SAVED as any).history ?? []) as { rhythm: any; odds: any }[];
const hist = (i: number) => ({ rhythm: H[i]?.rhythm ?? null, odds: H[i]?.odds ?? null });
const key = (i: number) => `OFDS-${i + 1}`;
// a link pasted or tracked may be any saved real read: the four examples, or one of the busy site's (the Rails fix of the film)
const savedRead = (link: unknown) => {
  const want = String(link ?? '').toLowerCase();
  const i = routes.findIndex((x) => x.url.toLowerCase() === want);
  if (i >= 0) return { r: routes[i], now: NOW, history: hist(i) };
  const B = BUSY as any;
  const j = (B.routes as any[]).findIndex((x) => x.url.toLowerCase() === want);
  return j >= 0 ? { r: B.routes[j], now: new Date(B.readAt), history: B.history[j] ?? {} } : null;
};
const summary = (i: number) => `Waiting for ${PLAIN[i]}: ${routes[i].title}`;
const woken = (i: number) => (groupOf(routes[i]) === 'arrived' ? NOW.toISOString() : null);

export async function mockCall(name: string, payload?: any): Promise<unknown> {
  if (name === 'getPage') {
    const tracked = tracking ? routes.map((r, i) => ({ workItem: key(i), summary: presentation ? '' : summary(i), link: presentation ? null : r.url, wake: true, wokenAt: woken(i), view: routeView(r, { presentation, now: NOW, plainName: presentation ? PLAIN[i] : undefined, ...hist(i) }) })) : [];
    return {
      ok: true, presentation,
      examples: routes.map((r, i) => ({ link: presentation ? null : r.url, why: WHY[i], saved: false, view: routeView(r, { presentation, now: NOW, plainName: PLAIN[i], ...hist(i) }) })),
      exampleSummary: summaryLine(routes, NOW, false), tracked,
      summary: tracked.length ? summaryLine(routes, NOW) : 'Nothing on your site is tracked yet. Paste a link, or open a work item that names one.',
      reads: { thisHour: 9, cap: 1200, keys: true }, fairUse: { ok: true, used: 3.2, cap: 500 },
      isAdmin: true, settings: { moveTo: { OFDS: 'To Do' } }, starter: tracking ? { projectKey: 'OFDS', items: routes.length } : null, canStart: !tracking,
    };
  }
  if (name === 'getItem') {
    const i = Math.max(0, Number(String(payload?.issue?.key ?? 'OFDS-1').split('-')[1] ?? 1) - 1) % routes.length;
    // ?failedread: the route as the app shows it when a read fails: the last good read, and what failed (the server's own
    // words for a paused read, routes.ts); made for the picture, from the saved read
    if (q.has('failedread')) routes[i] = { ...routes[i], couldNotRead: 'The hourly read limit of this site was reached.' };
    return { ok: true, issueKey: key(i), done: false, presentation, trackers: [{ link: presentation ? null : routes[i].url, trackedLink: routes[i].url, wake: true, wakeAt: 'registry', wokenAt: woken(i), view: routeView(routes[i], { presentation, now: NOW, plainName: presentation ? PLAIN[i] : undefined, ...hist(i) }) }],
      // ?nofield: the panel on a project whose screens lack the field, for an admin; MOBL is the development site's real answer
      field: q.has('nofield') ? { projectKey: 'MOBL', missing: (LIVE_FIELD as any).seen.screens.filter((x: any) => !x.has).length, screens: (LIVE_FIELD as any).seen.screens.length } : null };
  }
  if (name === 'getArrived' && q.has('live')) return { ok: true, ...(LIVE_GADGET as any) };
  // ?fresh: a new install that tracks nothing yet; the gadget shows the live examples (rule 37)
  if (name === 'getArrived' && q.has('fresh')) return { ok: true, line: '', week: [], earlier: [], waiting: [], examples: routes.map((r, i) => ({ workItem: '', at: null, install: null, view: routeView(r, { presentation, now: NOW, plainName: PLAIN[i], ...hist(i) }) })) };
  if (name === 'getArrived' && q.has('busy')) {
    const B = BUSY as any; const now = new Date(B.readAt);
    const g = gadgetGroups(B.routes.map((r: any, i: number) => ({ workItem: `APP-${i + 1}`, route: r, i })), now);
    const row = (x: any) => ({ workItem: x.workItem, at: x.at ?? null, install: x.install ? shownInstall(x.route, presentation) : null, view: routeView(x.route, { presentation, now, ...(B.history[x.i] ?? {}) }) });
    return { ok: true, line: summaryLine(B.routes, now), week: g.week.map(row), earlier: g.earlier.map(row), waiting: g.waiting.map(row) };
  }
  if (name === 'getArrived') {
    const g = gadgetGroups(routes.map((r, i) => ({ workItem: key(i), route: r, i })), NOW);
    const row = (x: any) => ({ workItem: x.workItem, at: x.at ?? null, install: x.install ? shownInstall(x.route, presentation) : null, view: routeView(x.route, { presentation, now: NOW, ...hist(x.i) }) });
    return { ok: true, line: summaryLine(routes, NOW), week: g.week.map(row), earlier: g.earlier.map(row), waiting: g.waiting.map(row) };
  }
  // the field on a project's screens: the development site's real answer for MOBL (field-screens-live.json)
  if (name === 'fieldScreens') return String(payload?.key ?? '').toUpperCase() === 'MOBL' ? LIVE_FIELD.seen : { ok: false, error: `No project ${String(payload?.key ?? '').toUpperCase()} was found.` };
  if (name === 'addFieldToScreens') return LIVE_FIELD.added;
  // the panel's Track on a link that is not public: the server's own refusal (tracking.ts PUBLIC_ONLY), nothing stored
  if (name === 'trackOnItem') {
    const r = savedRead(payload?.link)?.r;
    if (!r) {
      // rule 88, as the server does: a number that does not exist in a project the picture copy knows as public is
      // "not found"; any other unknown link is "not public"
      const m = String(payload?.link ?? '').match(/github\.com\/([^/]+)\/([^/]+)\/(?:issues|pull)\/(\d+)/i);
      const known = m && routes.some((x) => x.url.toLowerCase().startsWith(`https://github.com/${m[1]}/${m[2]}/`.toLowerCase()));
      return { ok: false, error: known ? `Not tracked. Not found: ${m![1]}/${m![2]} has no issue or pull request ${m![3]}. Check the number.` : 'Not tracked. Only public links can be tracked.' };
    }
    // the server's own message (tracking.ts track) for a known fix; the work item key is the one typed
    const k = String(payload?.issueKey ?? '').toUpperCase();
    const woke = groupOf(r) === 'arrived';
    const ny = notYet(r);
    return { ok: true, message: `Tracked on ${k}. ${woke ? `It has arrived, so ${k} was woken now.` : `Not yet: ${ny.charAt(0).toLowerCase()}${ny.slice(1)}`}` };
  }
  if (name === 'setPresentation') { presentation = !!payload?.on; return { ok: true, presentation }; }
  if (name === 'lookUp') {
    const found = savedRead(payload?.link);
    if (!found) return { ok: false, error: 'The picture copy holds only its saved reads.' };
    return { ok: true, view: routeView(found.r, { presentation, now: found.now, ...found.history }), link: found.r.url };
  }
  return { ok: false, error: `${name} is not in the picture copy` };
}
