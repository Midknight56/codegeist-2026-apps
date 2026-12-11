// Rules 1 (wake text), 6, 7, 11, 12, 13, 15, 17, 18 and 22 of the rule list (the numbers in docs/reports/out-for-delivery/RULES-OFF.md).
import { describe, expect, it } from 'vitest';
import {
  decideWake, markWoken, routeAsOf, adviceOf, releaseRhythm, waitOdds, deadWaitDays, checkNote, planChecks, nextCheckAt, targetKey, parseLink,
  type Route, type Tracker,
} from '../src/index';

const D = (s: string) => new Date(s);
const NOW = D('2026-12-08T18:00:00Z');

function route(over: Partial<Route> = {}): Route {
  return {
    asked: 'https://github.com/acme/kit/issues/5', url: 'https://github.com/acme/kit/issues/5',
    target: { host: 'github', owner: 'acme', repo: 'kit', number: 5 }, kind: 'issue', title: 'Export cuts tables',
    stop: 'registry', end: null, reopened: false, reportedAt: '2026-10-03T10:00:00Z',
    fixed: { at: '2026-12-02T09:00:00Z', commit: 'abc1234def', pull: 991, how: 'pull' },
    released: { tag: 'v6.0.4', at: '2026-12-06T13:00:00Z', url: 'https://github.com/acme/kit/releases/tag/v6.0.4', prerelease: false, how: 'ancestry', first: true },
    registry: { system: 'npm', name: 'acme-kit', version: '6.0.4', at: '2026-12-06T14:02:00Z', url: 'https://www.npmjs.com/package/acme-kit/v/6.0.4' },
    registryNote: null, notHeldBy: [], notes: [], readAt: '2026-12-08T17:59:00Z', couldNotRead: null,
    ...over,
  };
}
const tracker = (over: Partial<Tracker> = {}): Tracker => ({ key: 'github:acme/kit#5', workItem: 'PLAT-31', wake: true, wakeAt: 'registry', createdAt: '2026-11-01T00:00:00Z', by: 'acc-1', wokenFix: null, wokenAt: null, ...over });

describe('the wake', () => {
  it('wakes once the stop it waits for is reached, with the four dates and the install line', () => {
    const w = decideWake(tracker(), route(), { done: false });
    expect(w.act).toBe(true);
    if (!w.act) return;
    expect(w.comment).toMatch(/3 Oct 2026/);
    expect(w.comment).toMatch(/2 Dec 2026/);
    expect(w.comment).toMatch(/6\.0\.4/);
    expect(w.comment).toMatch(/npm install acme-kit@6\.0\.4/);
    // rule 34: each stop and its date on its own short line, which Jira shows as a list
    expect(w.comment!.split('\n').filter((l) => l.startsWith('\u2022 '))).toHaveLength(4);
    expect(w.removeFlag).toBe(true);
  });
  it('does not wake before the stop is reached', () => {
    const w = decideWake(tracker(), route({ stop: 'fixed', released: null, registry: null }), { done: false });
    expect(w.act).toBe(false);
    if (!w.act) expect(w.why).toMatch(/not in a release yet/i);
  });
  it('rule 1: will not be fixed wakes once and says stop waiting', () => {
    const w = decideWake(tracker(), route({ stop: 'reported', end: 'wontfix', fixed: null, released: null, registry: null }), { done: false });
    expect(w.act).toBe(true);
    if (w.act) { expect(w.comment).toMatch(/stop waiting/i); expect(w.comment).toMatch(/will not be fixed/i); }
  });
  it('rule 6: a pulled release wakes nothing', () => {
    expect(decideWake(tracker(), route({ end: 'pulled', registry: null }), { done: false }).act).toBe(false);
  });
  it('a check that stopped at its limit says what it checked, not "not in a release yet"', () => {
    const w = decideWake(tracker(), route({ stop: 'fixed', released: null, registry: null, notes: ['Fixed on 2 Dec 2026. It is not in the 15 releases checked so far. More releases are left to check; the next check goes on from here.'] }), { done: false });
    expect(w.act).toBe(false);
    if (!w.act) { expect(w.why).not.toMatch(/not in a release yet/i); expect(w.why).toMatch(/checked so far/); }
  });
  it('a project with no npm or PyPI package (Go, Rust, Java) wakes at Released, since no registry stop can come', () => {
    const r = route({ stop: 'released', registry: null, registryNote: 'Registry not checked: no package on npm or PyPI says it comes from this project.' });
    const w = decideWake(tracker({ wakeAt: 'registry' }), r, { done: false });
    expect(w.act).toBe(true);
    expect(decideWake(tracker({ wakeAt: 'registry' }), { ...r, registryNote: null }, { done: false }).act).toBe(false);
  });
  it('a tracker that only shows the route never wakes', () => {
    expect(decideWake(tracker({ wake: false }), route(), { done: false }).act).toBe(false);
  });
  it('rule 12: two runs make one comment and one move', () => {
    const t = tracker();
    const first = decideWake(t, route(), { done: false }, { moveTo: 'Selected for Development' });
    expect(first.act).toBe(true);
    const after = markWoken(t, route(), NOW);
    const second = decideWake(after, route(), { done: false }, { moveTo: 'Selected for Development' });
    expect(second.act).toBe(false);
  });
  it('rule 7: after a reopen there is no second wake until it is fixed again, then one more', () => {
    const woken = markWoken(tracker(), route(), NOW);
    expect(decideWake(woken, route({ stop: 'reported', reopened: true, fixed: null, released: null, registry: null }), { done: false }).act).toBe(false);
    const fixedAgain = route({ fixed: { at: '2026-12-20T09:00:00Z', commit: 'fff0001', pull: 1002, how: 'pull' }, released: { tag: 'v6.0.6', at: '2026-12-21T00:00:00Z', url: 'u', prerelease: false, how: 'ancestry', first: true }, registry: { system: 'npm', name: 'acme-kit', version: '6.0.6', at: '2026-12-21T00:10:00Z', url: 'u' } });
    expect(decideWake(woken, fixedAgain, { done: false }).act).toBe(true);
  });
  it('rule 13: a work item that is already done is never moved', () => {
    const w = decideWake(tracker(), route(), { done: true }, { moveTo: 'Selected for Development' });
    if (w.act) expect(w.moveTo).toBeNull();
    const open = decideWake(tracker(), route(), { done: false }, { moveTo: 'Selected for Development' });
    expect(open.act && open.moveTo).toBe('Selected for Development');
  });
  it('a failed read never wakes', () => {
    expect(decideWake(tracker(), route({ couldNotRead: 'rate limit' }), { done: false }).act).toBe(false);
  });
});

describe('when to expect it (rule 11)', () => {
  const days = (list: number[]) => list.map((d) => new Date(NOW.getTime() - d * 864e5).toISOString());
  it('under 4 releases: too few releases to tell, never a figure', () => {
    const r = releaseRhythm(days([3, 20, 40]), NOW);
    expect(r.tooFew).toBe(true);
  });
  it('several releases on one day count as one release day', () => {
    const same = days([6, 6, 6, 15, 15, 24, 33, 33, 42]);
    const r = releaseRhythm(same, NOW);
    expect(r.tooFew).toBe(false);
    if (!r.tooFew) { expect(r.medianDays).toBe(9); expect(r.lowDays).toBe(9); expect(r.count).toBe(5); }
  });
  it('gives the middle gap, the middle half and the last release age', () => {
    const r = releaseRhythm(days([6, 15, 24, 33, 42, 51, 60]), NOW);
    expect(r.tooFew).toBe(false);
    if (!r.tooFew) { expect(r.medianDays).toBe(9); expect(r.lastDaysAgo).toBe(6); expect(r.lowDays).toBe(9); expect(r.highDays).toBe(9); }
  });
});

describe('wait or work around (rule 11)', () => {
  const issue = (createdDaysAgo: number, closedAfterDays: number | null, reason = 'completed') => ({
    created_at: new Date(NOW.getTime() - createdDaysAgo * 864e5).toISOString(),
    closed_at: closedAfterDays === null ? null : new Date(NOW.getTime() - (createdDaysAgo - closedAfterDays) * 864e5).toISOString(),
    state_reason: closedAfterDays === null ? null : reason,
  });
  it('under 30 cases: too few to tell', () => {
    const r = waitOdds(Array.from({ length: 29 }, () => issue(900, null)), 400, NOW);
    expect(r.tooFew).toBe(true);
  });
  it('counts, of issues that reached this age, those closed as fixed in the next 30 days', () => {
    const sample = [
      ...Array.from({ length: 3 }, () => issue(900, 410)),            // reached 400 days, fixed at 410: counts
      ...Array.from({ length: 2 }, () => issue(900, 415, 'not_planned')), // closed but not fixed: not counted
      ...Array.from({ length: 95 }, () => issue(900, null)),          // still open
      ...Array.from({ length: 20 }, () => issue(900, 100)),           // closed before 400 days: not at risk
      ...Array.from({ length: 10 }, () => issue(200, null)),          // too young to know: left out
    ];
    const r = waitOdds(sample, 400, NOW);
    expect(r.tooFew).toBe(false);
    if (!r.tooFew) { expect(r.cases).toBe(100); expect(r.inHundred).toBe(3); }
  });
  it('pull requests are not issues', () => {
    const r = waitOdds(Array.from({ length: 40 }, () => ({ ...issue(900, null), pull_request: {} })), 400, NOW);
    expect(r.tooFew).toBe(true);
  });
});

describe('dead wait (rule 18)', () => {
  it('is zero when a person touched the work item on the day of the fix', () => {
    expect(deadWaitDays('2026-12-06T14:02:00Z', ['2026-12-06T20:00:00Z'], NOW)).toBe(0);
  });
  it('counts whole days to the first touch after it arrived', () => {
    expect(deadWaitDays('2026-11-01T10:00:00Z', ['2026-10-30T00:00:00Z', '2026-11-11T09:00:00Z'], NOW)).toBe(10);
  });
  it('counts to today when nobody touched it', () => {
    expect(deadWaitDays('2026-11-28T18:00:00Z', [], NOW)).toBe(10);
  });
});

describe('agent notes are checked against the record (rule 15)', () => {
  it('a version the record does not hold is refused, naming the true one', () => {
    const r = checkNote('Good news: the fix shipped in 6.0.5.', route());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.text).toBe('Not posted. 6.0.5 is not in the record. The fix is in 6.0.4.');
  });
  it('a date the record does not hold is refused', () => {
    const r = checkNote('Released on 9 Dec 2026 as 6.0.4.', route());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.text).toMatch(/9 Dec 2026 is not in the record/);
  });
  it('a stop the route has not reached is refused', () => {
    const r = checkNote('It is released now.', route({ stop: 'fixed', released: null, registry: null }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.text).toMatch(/merged but not in a release yet/);
  });
  it('a note that says only what the record holds passes', () => {
    expect(checkNote('Fixed on 2 Dec 2026 and released as v6.0.4 on 6 Dec 2026. It is on the registry as 6.0.4.', route()).ok).toBe(true);
  });
  it('Will not be fixed cannot be called fixed', () => {
    const r = checkNote('The fix has arrived.', route({ stop: 'reported', end: 'wontfix', fixed: null, released: null, registry: null }));
    expect(r.ok).toBe(false);
  });
});

describe('the scheduler (rules 17 and 22)', () => {
  it('rule 22: one upstream item tracked from five work items is read once per check', () => {
    const key = targetKey(parseLink('https://github.com/acme/kit/issues/5')!);
    const trackers = ['A-1', 'A-2', 'B-3', 'B-4', 'C-5'].map((w) => tracker({ key, workItem: w }));
    const plan = planChecks(trackers, new Map(), NOW, { meterOk: true, maxPerRun: 50 });
    expect(plan.checks).toEqual([key]);
  });
  it('rule 17: at the monthly cap the checks stop and a banner says so', () => {
    const plan = planChecks([tracker()], new Map(), NOW, { meterOk: false, maxPerRun: 50 });
    expect(plan.checks).toEqual([]);
    expect(plan.banner).toMatch(/monthly fair use reached/i);
  });
  it('checks open issues every 6 hours, merged fixes hourly, fresh releases every 5 minutes, arrived never', () => {
    const at = (r: Route) => { const n = nextCheckAt(r, NOW); return n ? (n.getTime() - NOW.getTime()) / 60000 : null; };
    expect(at(route({ stop: 'reported', fixed: null, released: null, registry: null }))).toBe(360);
    expect(at(route({ stop: 'fixed', released: null, registry: null }))).toBe(60);
    expect(at(route({ stop: 'released', registry: null, released: { tag: 'v6.0.4', at: '2026-12-08T17:30:00Z', url: 'u', prerelease: false, how: 'ancestry', first: true } }))).toBe(5);
    expect(at(route({ stop: 'released', registry: null, released: { tag: 'v6.0.4', at: '2026-12-08T10:00:00Z', url: 'u', prerelease: false, how: 'ancestry', first: true } }))).toBe(60);
    expect(at(route())).toBeNull();
    expect(at(route({ end: 'wontfix' }))).toBeNull();
  });
  it('only due items are checked, and never more than the cap per run', () => {
    const routes = new Map<string, { route: Route; nextAt: string | null }>();
    const ts: Tracker[] = [];
    for (let i = 0; i < 80; i++) { const k = `github:a/b#${i}`; ts.push(tracker({ key: k })); routes.set(k, { route: route(), nextAt: i < 70 ? '2026-12-08T17:00:00Z' : '2026-12-09T00:00:00Z' }); }
    const plan = planChecks(ts, routes, NOW, { meterOk: true, maxPerRun: 50 });
    expect(plan.checks).toHaveLength(50);
  });
});

describe('rule 25: the backtest sees only what was known that day', () => {
  it('takes away every stop reached after the day, so the verdict is made as it would have been', () => {
    const r = route();
    expect(routeAsOf(r, D('2026-10-01T00:00:00Z'))).toBeNull();
    const reported = routeAsOf(r, D('2026-11-01T00:00:00Z'))!;
    expect([reported.stop, reported.fixed, reported.released, reported.registry]).toEqual(['reported', null, null, null]);
    const fixed = routeAsOf(r, D('2026-12-04T00:00:00Z'))!;
    expect([fixed.stop, fixed.released, fixed.registry]).toEqual(['fixed', null, null]);
    expect(adviceOf(fixed, { rhythm: { tooFew: false, count: 20, medianDays: 10, lowDays: 7, highDays: 14, lastDaysAgo: 3 }, now: D('2026-12-04T00:00:00Z') })?.verdict).toBe('Wait');
    expect(routeAsOf(r, D('2026-12-06T13:30:00Z'))!.stop).toBe('released');
    expect(routeAsOf(r, D('2026-12-07T00:00:00Z'))!.stop).toBe('registry');
  });
  it('an end that came later (closed as not planned) is not known on the day', () => {
    const then = routeAsOf(route({ end: 'wontfix', stop: 'reported', fixed: null, released: null, registry: null }), D('2026-11-01T00:00:00Z'))!;
    expect(then.end).toBeNull();
    expect(adviceOf(then, { odds: { tooFew: false, cases: 40, inHundred: 30 }, now: D('2026-11-01T00:00:00Z') })?.verdict).toBe('Not sure');
  });
});
