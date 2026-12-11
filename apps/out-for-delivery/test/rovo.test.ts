// The Rovo actions and MCP tools: the same records as the screens, refusals in the app's own words (rules 9 and 15).
import { describe, expect, it } from 'vitest';
import { ReadError, parseLink, linkIn, type Route } from '@cg/engine-out-for-delivery';
import * as Rovo from '../server/rovo';

const NOW = new Date('2026-12-08T19:00:00Z');
const PYD = 'https://github.com/pydantic/pydantic/issues/13993';
const RAILS = 'https://github.com/rails/rails/pull/58875';
const base = (link: string): Route => ({
  asked: link, url: link, target: parseLink(link)!, kind: 'issue', title: 'A fix', stop: 'reported', end: null, reopened: false,
  reportedAt: '2026-10-14T00:00:00Z', fixed: null, released: null, registry: null, registryNote: null, notHeldBy: [], notes: [],
  readAt: NOW.toISOString(), couldNotRead: null,
});
const ARRIVED: Route = {
  ...base(PYD), stop: 'registry', fixed: { at: '2026-10-14T00:00:00Z', commit: 'abc', pull: 13997, how: 'pull' },
  released: { tag: 'v2.14.2', at: '2026-10-29T00:00:00Z', url: 'https://github.com/pydantic/pydantic/releases/tag/v2.14.2', prerelease: false, how: 'notes', first: true },
  registry: { system: 'pypi', name: 'pydantic', version: '2.14.2', at: '2026-10-29T00:00:00Z', url: 'https://pypi.org/project/pydantic/2.14.2/' },
};
const MERGED: Route = { ...base(RAILS), stop: 'fixed', fixed: { at: '2026-09-25T00:00:00Z', commit: 'def', pull: 58875, how: 'merged' } };

function deps(over: Partial<Rovo.Deps> = {}) {
  const posted: { issueKey: string; text: string }[] = [];
  const d: Rovo.Deps = {
    lookUp: async (link) => {
      if (link === PYD) return { route: ARRIVED, rhythm: null, odds: null };
      if (link === RAILS) return { route: MERGED, rhythm: { tooFew: false, count: 30, medianDays: 33, lowDays: 12, highDays: 67, lastDaysAgo: 34 }, odds: null };
      throw new ReadError('private', 'The host answered 404.');
    },
    trackedOn: async (issueKey) => (issueKey === 'OD-1' ? [{ link: PYD, wake: true, route: ARRIVED }] : issueKey === 'OD-2' ? [{ link: RAILS, wake: true, route: MERGED }] : issueKey === 'OD-9' ? null : []),
    arrivedThisWeek: async () => [{ issueKey: 'OD-1', route: ARRIVED }],
    track: async (i) => ({ ok: true, message: `Tracked on ${i.issueKey}.` }),
    untrack: async (i) => ({ ok: true, message: `Stopped tracking it on ${i.issueKey}.` }),
    wakeNow: async () => ({ ok: false, message: 'Not woken. The fix is merged but not in a release yet.' }),
    postComment: async (issueKey, text) => { posted.push({ issueKey, text }); },
    now: () => NOW,
    ...over,
  };
  return { d, posted };
}

describe('where_is_the_fix', () => {
  it('gives the four stops with their dates, and the sources', async () => {
    const out = JSON.parse(await Rovo.whereIsTheFix(deps().d, { link: PYD }));
    expect(out.stop).toBe('On the registry');
    expect(out.stops).toEqual([
      { stop: 'Reported', date: '14 Oct 2026' },
      { stop: 'Fixed', date: '14 Oct 2026', detail: 'pull request 13997' },
      { stop: 'Released', date: '29 Oct 2026', detail: 'v2.14.2' },
      { stop: 'On the registry', date: '29 Oct 2026', detail: 'pydantic 2.14.2 on PyPI' },
    ]);
    expect(out.install).toBe('pip install pydantic==2.14.2');
    expect(out.sources.map((s: any) => s.url)).toContain(PYD);
  });
  // Production, 10 Dec 2026: the starter "Show the route of https://github.com/pydantic/pydantic/issues/13993" was sent as
  // "Show the route of " plus a link card titled "model_json_schema() does not honor by_alias=True for validation ·
  // Issue #13993 · pydantic/pydantic", and the agent answered "only public links can be read". Each shape a card's link
  // can reach the action in is read as the same link.
  const TITLE = 'model_json_schema() does not honor by_alias=True for validation · Issue #13993 · pydantic/pydantic';
  it.each([
    ['the address with a "?" after it', `${PYD}?`],
    ['the address with a full stop after it', `${PYD}.`],
    ['the whole message', `Show the route of ${PYD}`],
    ['the address without https', 'github.com/pydantic/pydantic/issues/13993'],
    ['a markdown link', `[${TITLE}](${PYD})`],
    ['a smart link in angle brackets', `<${PYD}|smart-link>`],
    ['an address with a smart link mark', `${PYD}|smart-link`],
    ['the card as rich text', JSON.stringify({ type: 'inlineCard', attrs: { url: `${PYD}?` } })],
    ['the card title only', TITLE],
    ['the message with the card title', `Show the route of ${TITLE} | Initial Checks I confirm that I'm using Pydantic V2 | GitHub`],
  ])('reads %s as the link', async (_, link) => {
    const out = JSON.parse(await Rovo.whereIsTheFix(deps().d, { link }));
    expect(out.stop).toBe('On the registry');
  });
  // Production, 10 Dec 2026 (second press): Rovo gave the action the text "<redacted URL>" in place of the card's address.
  // A link written with no address at all reaches the app: "owner/repo issue N".
  it.each([
    ['the starter', 'Show the route of pydantic/pydantic issue 13993'],
    ['owner/repo issue N', 'pydantic/pydantic issue 13993'],
    ['owner/repo#N', 'pydantic/pydantic#13993'],
    ['owner/repo issue #N', 'pydantic/pydantic issue #13993'],
  ])('reads %s as the link', async (_, link) => {
    const out = JSON.parse(await Rovo.whereIsTheFix(deps().d, { link }));
    expect(out.stop).toBe('On the registry');
  });
  it('reads owner/repo pull request N as its pull request', () => {
    expect(linkIn('rails/rails pull request 58875')).toBe(RAILS);
    expect(linkIn('rails/rails PR 58875')).toBe(RAILS);
  });
  it('a link the chat hid is answered with how to type it, not as a private link', async () => {
    const hid = 'Not read. The chat hid the link. Type it as owner/repo issue N, for example: pydantic/pydantic issue 13993.';
    expect(await Rovo.whereIsTheFix(deps().d, { link: '<redacted URL>' })).toBe(hid);
    expect(await Rovo.whereIsTheFix(deps().d, { link: 'Show the route of <redacted URL>' })).toBe(hid);
    expect(await Rovo.waitOrWorkAround(deps().d, { link: '<redacted URL>' })).toBe(hid);
  });
  it('reads a link the chat wrapped in code marks (production, 11 Dec 2026: the action got ".../issues/24322%60")', () => {
    const VITE = 'https://github.com/vitejs/vite/issues/24322';
    for (const s of [`${VITE}\``, `${VITE}%60`, `\`\`\`${VITE}\`\`\``, `\`${VITE}\``]) expect(linkIn(s), s).toBe(VITE);
  });
  it('reads a pull request title as its pull request', () => {
    expect(linkIn('fix(preview): close the preview server when it fails to start by someone · Pull Request #24322 · vitejs/vite')).toBe('https://github.com/vitejs/vite/pull/24322');
  });
  it('a private or missing link is refused in plain words', async () => {
    expect(await Rovo.whereIsTheFix(deps().d, { link: 'https://github.com/x/y/issues/1' })).toBe('Not read. Only public links can be read.');
    expect(await Rovo.whereIsTheFix(deps().d, { link: 'my bug' })).toBe('Not read. Only public links can be read.');
  });
});

describe('wait_or_work_around', () => {
  it('a merged fix gives the release rhythm; Rails releases about every 33 days, so it says Not sure (rule 30)', async () => {
    const out = JSON.parse(await Rovo.waitOrWorkAround(deps().d, { link: RAILS }));
    expect(out.verdict).toBe('Not sure');
    expect(out.advice).toMatch(/^Not sure\. The fix is made and waits for a release\. It releases only about every 33 days, too seldom to count on\. The next release is 1 day later than its usual gap\./);
    expect(out.when).toBe('This project releases about every 33 days (middle half: 12 to 67). The last release was 34 days ago.');
  });
  it('rule 56: an old open issue is a forecast, "Likely a long wait", the same words as the card', async () => {
    const OPEN = 'https://github.com/microsoft/TypeScript/issues/63769';
    const odds = { tooFew: false, cases: 84, inHundred: 2 } as any;
    const out = JSON.parse(await Rovo.waitOrWorkAround(deps({ lookUp: async () => ({ route: { ...base(OPEN), reportedAt: '2025-03-11T00:00:00Z' }, rhythm: null, odds }) }).d, { link: OPEN }));
    expect(out.verdict).toBe('Likely a long wait');
    expect(out.advice).toMatch(/^Likely a long wait\. /);
  });
  it('an arrived fix says to install it', async () => {
    const out = JSON.parse(await Rovo.waitOrWorkAround(deps().d, { link: PYD }));
    expect(out.verdict).toBe('No need to wait');
    expect(out.advice).toMatch(/pip install pydantic==2\.14\.2/);
  });
});

describe('tracking_for_work_item', () => {
  it('lists what the work item tracks', async () => {
    const out = JSON.parse(await Rovo.trackingForWorkItem(deps().d, { issueKey: 'od-2' }));
    expect(out.workItem).toBe('OD-2');
    expect(out.tracked[0]).toMatchObject({ link: RAILS, stop: 'Fixed', wakes: true });
  });
  it('a work item the person cannot see is refused', async () => {
    expect(await Rovo.trackingForWorkItem(deps().d, { issueKey: 'OD-9' })).toBe('Not read. You cannot see OD-9, or it does not exist.');
  });
});

describe('post_tracking_note (rule 15)', () => {
  it('a later version than the record holds is refused, and nothing is posted', async () => {
    const { d, posted } = deps();
    const out = await Rovo.postTrackingNote(d, { issueKey: 'OD-1', link: PYD, text: 'The fix shipped in 2.14.3, upgrade now.' });
    expect(out).toBe('Not posted. 2.14.3 is not in the record. The fix is in 2.14.2.');
    expect(posted).toEqual([]);
  });
  it('a stop the record does not hold is refused', async () => {
    const { d, posted } = deps();
    const out = await Rovo.postTrackingNote(d, { issueKey: 'OD-2', link: RAILS, text: 'Good news, this is released.' });
    expect(out).toBe('Not posted. The fix is merged but not in a release yet.');
    expect(posted).toEqual([]);
  });
  it('a note that the record holds is posted on the work item', async () => {
    const { d, posted } = deps();
    const out = await Rovo.postTrackingNote(d, { issueKey: 'OD-1', link: PYD, text: 'The fix is in 2.14.2, out since 29 Oct 2026.' });
    expect(out).toBe('Posted on OD-1.');
    expect(posted).toEqual([{ issueKey: 'OD-1', text: 'The fix is in 2.14.2, out since 29 Oct 2026.' }]);
  });
  it("the film's note with a version the record does not hold is refused for that version, with the link in code marks", async () => {
    const { d, posted } = deps();
    const out = await Rovo.postTrackingNote(d, { issueKey: 'OD-1', link: `${PYD}%60`, text: 'The fix is out in version 9.9.' });
    expect(out).toBe('Not posted. 9.9 is not in the record. The fix is in 2.14.2.');
    expect(posted).toEqual([]);
  });
  it('a link the work item does not track is refused', async () => {
    const out = await Rovo.postTrackingNote(deps().d, { issueKey: 'OD-2', link: PYD, text: 'The fix is in 2.14.2.' });
    expect(out).toBe('Not posted. OD-2 does not track that link.');
  });
});

describe('write actions pass the tracking rules through', () => {
  it('start_tracking and wake_now return the rule words', async () => {
    expect(await Rovo.startTracking(deps().d, { issueKey: 'OD-3', link: RAILS })).toBe('Tracked on OD-3.');
    expect(await Rovo.wakeNowAction(deps().d, { issueKey: 'OD-2', link: RAILS })).toBe('Not woken. The fix is merged but not in a release yet.');
  });
  it('start_tracking refuses a stop that is not one of the four', async () => {
    expect(await Rovo.startTracking(deps().d, { issueKey: 'OD-3', link: RAILS, wakeAt: 'shipped' })).toBe('Not tracked. Wake at one of: fixed, released, registry.');
  });
});

describe('fixes_ready', () => {
  it('lists the tracked fixes that arrived this week', async () => {
    const out = JSON.parse(await Rovo.fixesReady(deps().d, {}));
    expect(out.line).toBe('1 fix arrived this week.');
    expect(out.arrived[0]).toMatchObject({ workItem: 'OD-1', version: 'pydantic 2.14.2', arrived: '29 Oct 2026' });
  });
});

// Rule 84: every folder in skills/ is a Rovo skill the manifest declares, and every declared skill has its folder.
// A judge who opens skills/ sees only skills the app has.
describe('rule 84: the skills folder matches the manifest', () => {
  it('the folders in skills/ and the rovo:skill keys are the same set', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const app = resolve(__dirname, '..');
    const folders = readdirSync(resolve(app, 'skills')).sort();
    const man = readFileSync(resolve(app, 'manifest.yml'), 'utf8');
    const block = man.slice(man.indexOf('  rovo:skill:'), man.indexOf('  rovo:mcp:'));
    const keys = [...block.matchAll(/- key: ([\w-]+)/g)].map((m) => m[1]).sort();
    expect(folders).toEqual(keys);
  });
});

// Rule 86: every skills/ path a judge text names is a real folder of the app.
describe('rule 86: judge texts name only real skill folders', () => {
  it('each skills/<name> path in the judge texts exists', async () => {
    const { readFileSync, existsSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const app = resolve(__dirname, '..');
    const root = resolve(app, '../..');
    const texts = ['apps/out-for-delivery/JUDGES.md', 'docs/submission/out-for-delivery/JUDGES-MORE.md', 'docs/submission/out-for-delivery/devpost.md', 'docs/submission/out-for-delivery/help.md'];
    const named = texts.flatMap((f) => [...readFileSync(resolve(root, f), 'utf8').matchAll(/skills\/([\w-]+)/g)].map((m) => `${f}: ${m[1]}`));
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((n) => !existsSync(resolve(app, 'skills', n.split(': ')[1])))).toEqual([]);
  });
});

// Rule 88: a number that does not exist in a public project is "not found", in Rovo's words too.
describe('rule 88: Rovo says "not found" for a missing number', () => {
  it('where_is_the_fix and wait_or_work_around pass the engine\'s message on', async () => {
    const miss = new ReadError('missing' as any, 'Not found: pydantic/pydantic has no issue or pull request 99999999. Check the number.');
    const { d } = deps({ lookUp: async () => { throw miss; } });
    const link = 'https://github.com/pydantic/pydantic/issues/99999999';
    expect(await Rovo.whereIsTheFix(d, { link })).toBe('Not read. Not found: pydantic/pydantic has no issue or pull request 99999999. Check the number.');
    expect(await Rovo.waitOrWorkAround(d, { link })).toBe('Not read. Not found: pydantic/pydantic has no issue or pull request 99999999. Check the number.');
  });
});

// Rule 89: when the fix shipped only as a copy on another release line, where_is_the_fix says so in its own field, so
// the agent's answer carries it (judge B: the live reply on aiohttp 13830 did not say 3.14.4 holds a copy).
describe('rule 89: the tool result names a copied fix', () => {
  it('a release found through its notes gives "copied": merged on another branch, copied into the release', async () => {
    const out = JSON.parse(await Rovo.whereIsTheFix(deps().d, { link: PYD }));
    expect(out.copied).toBe('The fix was merged on another branch and copied into v2.14.2. Say this in the answer.');
  });
  it('a release whose tag holds the commit has no "copied" field', async () => {
    const held = { ...ARRIVED, released: { ...ARRIVED.released!, how: 'ancestry' as const } };
    const { d } = deps({ lookUp: async () => ({ route: held, rhythm: null, odds: null }) });
    expect(JSON.parse(await Rovo.whereIsTheFix(d, { link: PYD })).copied).toBeUndefined();
  });
});

// Rule 91: the manifest has the app.rovo block Forge asks of every app with a Rovo skill or MCP module, with the
// values in docs/reports/app-rovo-values.md (tag fixwatch).
describe('rule 91: the app.rovo block', () => {
  it('sits right under app: with tag, description and keywords', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const m = readFileSync(resolve(__dirname, '../manifest.yml'), 'utf8').replace(/\r/g, '');
    expect(m).toContain('\napp:\n  rovo:\n    tag: fixwatch\n    description: "Track the outside fix a work item waits for, and say whether to wait or work around it"\n    keywords:\n      - upstream\n      - fix\n      - release\n      - blocked\n');
  });
});
