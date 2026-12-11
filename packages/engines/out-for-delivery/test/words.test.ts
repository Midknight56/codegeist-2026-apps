// What the screens say, and rule 16 (Presentation view: no outside name on screen).
import { describe, expect, it } from 'vitest';
import { routeView, summaryLine, stopLabel, adviceOf, gadgetGroups, OUTSIDE_NAMES, resolve, parseLink, type Route } from '../src/index';
import { savedCase, SAVED_CASES } from '../src/fixtures/index';

const NOW = new Date('2026-12-08T18:00:00Z');
const all = async (): Promise<Route[]> => {
  const out: Route[] = [];
  for (const name of SAVED_CASES) {
    const c = savedCase(name);
    try { out.push(await resolve(c.source, parseLink(c.asked)!, { now: NOW })); } catch { /* the missing link has no route */ }
  }
  return out;
};
const textOf = (v: unknown): string => JSON.stringify(v);

describe('the route view', () => {
  it('says every reached stop with its date, and what is still to come', async () => {
    const c = savedCase('trimesh-2488');
    const r = await resolve(c.source, parseLink(c.asked)!, { now: NOW });
    const v = routeView(r, { presentation: false, now: NOW });
    expect(v.stops.map((s) => s.label)).toEqual(['Reported', 'Fixed', 'Released', 'On the registry']);
    expect(v.stops.every((s) => s.reached)).toBe(true);
    expect(v.stops[2].detail).toMatch(/4\.10\.1/);
    expect(v.lozenge).toBe('On the registry');
    expect(v.source).toMatch(/mikedh\/trimesh, issue 2488/);
  });
  it('the lozenge names every end in plain words', () => {
    expect(stopLabel('registry', null)).toBe('On the registry');
    expect(stopLabel('reported', 'wontfix')).toBe('Will not be fixed');
    expect(stopLabel('released', 'pulled')).toBe('Release pulled');
    expect(stopLabel('reported', 'untraced')).toBe('Change not traced');
  });
  it('the summary counts arrived this week, waiting for a release and not fixed yet', () => {
    const base = { readAt: NOW.toISOString() } as Route;
    const line = summaryLine([
      { ...base, stop: 'registry', end: null, registry: { at: '2026-12-06T00:00:00Z' } } as Route,
      { ...base, stop: 'fixed', end: null } as Route,
      { ...base, stop: 'fixed', end: null } as Route,
      { ...base, stop: 'reported', end: null } as Route,
    ], NOW);
    expect(line).toBe('1 fix arrived this week. 2 are waiting for a release. 1 is not fixed yet.');
  });
  it('for the examples, an older arrival still counts as arrived', () => {
    const base = { readAt: NOW.toISOString() } as Route;
    const old = { ...base, stop: 'registry', end: null, registry: { at: '2026-10-29T00:00:00Z' } } as Route;
    expect(summaryLine([old], NOW)).toBe('Nothing new this week. 1 arrived before.');
    expect(summaryLine([old], NOW, false)).toBe('1 fix arrived.');
  });
  it('writes dates as people read them, never as computer dates', async () => {
    const c = savedCase('rails-58875');
    const r = await resolve(c.source, parseLink(c.asked)!, { now: NOW });
    expect(r.notes.join(' ')).toMatch(/Fixed on 25 Sep 2026\. Not in a release yet\./);
    expect(r.notes.join(' ')).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });
});

describe('rule 16: Presentation view shows no outside name', () => {
  it('lists the names it hides', () => {
    for (const n of ['GitHub', 'npm', 'PyPI', 'OSV', 'deps.dev']) expect(OUTSIDE_NAMES).toContain(n);
  });
  it('no outside name and no project name appears in any route view with the setting on', async () => {
    const routes = await all();
    expect(routes.length).toBeGreaterThan(8);
    for (const r of routes) {
      const t = textOf(routeView(r, { presentation: true, now: NOW }));
      for (const n of OUTSIDE_NAMES) expect(t.toLowerCase(), `${n} in ${r.url}`).not.toContain(n.toLowerCase());
      const g = r.target.host === 'github' ? r.target : null;
      if (g) { expect(t).not.toContain(g.owner); expect(t.toLowerCase()).not.toContain(`${g.repo.toLowerCase()} `); }
      // a name is hidden as a whole word: a short package name such as "ase" is also part of "release"
      const word = (n: string) => new RegExp(`(^|[^A-Za-z0-9_])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^A-Za-z0-9_])`, 'i');
      if (r.registry) expect(t).not.toMatch(word(r.registry.name));
      if (r.target.host === 'gitlab') expect(t).not.toMatch(word(r.target.project));
    }
  });
  it('with the setting on, an install line keeps only its version, never "install the project==" (trimesh 2488)', async () => {
    const c = savedCase('trimesh-2488');
    const r = await resolve(c.source, parseLink(c.asked)!, { now: NOW });
    const a = routeView(r, { presentation: true, now: NOW }).advice!;
    expect(a.why).toEqual([`It is out: version ${r.registry!.version}.`, `Install version ${r.registry!.version}.`]);
    expect(textOf(routeView(r, { presentation: true, now: NOW }))).not.toMatch(/the project ?==|the project \d/);
  });
  it('with the setting on, a release tag that names a package keeps only its version (vite 24322: "plugin-legacy@8.2.5")', async () => {
    const c = savedCase('vite-24322');
    const saved = await resolve(c.source, parseLink(c.asked)!, { now: NOW });
    // the saved answers are from before its release; the live site read it released on 10 Dec 2026 as this tag
    const r = { ...saved, stop: 'released', released: { at: '2026-12-10T00:00:00Z', tag: 'plugin-legacy@8.2.5' } } as Route;
    const t = textOf(routeView(r, { presentation: true, now: NOW }));
    expect(textOf(routeView(r, { presentation: false, now: NOW }))).toMatch(/plugin-legacy@8\.2\.5/);
    // a tag of a package in the same project, "name@version", is that package's name: the film showed it at 1:31
    expect(t).not.toMatch(/[A-Za-z][\w.-]*@\d/);
    expect(t).toMatch(/version \d+\.\d+\.\d+/);
  });
  it('with the setting off, the real names show', async () => {
    const c = savedCase('vite-24146');
    const r = await resolve(c.source, parseLink(c.asked)!, { now: NOW });
    const t = textOf(routeView(r, { presentation: false, now: NOW }));
    expect(t).toContain('vitejs/vite');
    expect(t).toContain('npm');
  });
});

describe('wait or work around, on the card (rule 11)', () => {
  const at = async (name: string) => { const c = savedCase(name); return resolve(c.source, parseLink(c.asked)!, { now: NOW }); };
  it('a fix waiting for a release says Wait, with when the next release is due and the count it comes from (rails 58875)', async () => {
    const r = await at('rails-58875');
    const rh = { tooFew: false as const, count: 30, medianDays: 7, lowDays: 5, highDays: 9, lastDaysAgo: 2 };
    const a = adviceOf(r, { rhythm: rh, odds: null, now: NOW })!;
    expect(a.verdict).toBe('Wait');
    expect(a.why.join(' ')).toMatch(/due in about 5 days/);
    expect(a.why.join(' ')).toMatch(/last 30 releases/);
    expect(routeView(r, { presentation: false, now: NOW, rhythm: rh }).advice?.verdict).toBe('Wait');
  });
  it('rule 29: Wait never claims more than the backtest shows: it says it is not a promise, with the share that shipped (S5: 9 of 12; held out, S2: 99 of 124)', async () => {
    const r = await at('rails-58875');
    const a = adviceOf(r, { rhythm: { tooFew: false, count: 30, medianDays: 7, lowDays: 5, highDays: 9, lastDaysAgo: 2 }, odds: null, now: NOW })!;
    expect(a.why[a.why.length - 1]).toBe('Not a promise: in past cases like this, about 8 in 10 fixes shipped within 30 days.');
  });
  it('rule 30: a project that releases less often than about every 10 days says Not sure, says how seldom, and the share that shipped (S5: 10 of 37; held out, S2: 73 of 143)', async () => {
    const r = await at('rails-58875');
    const slow = adviceOf(r, { rhythm: { tooFew: false, count: 30, medianDays: 33, lowDays: 14, highDays: 52, lastDaysAgo: 20 }, odds: null, now: NOW })!;
    expect(slow.verdict).toBe('Not sure');
    expect(slow.why[1]).toBe('It releases only about every 33 days, too seldom to count on.');
    expect(slow.why.join(' ')).toMatch(/due in about 13 days/);
    expect(slow.why[slow.why.length - 1]).toBe('In past cases like this, 3 to 5 in 10 fixes shipped within 30 days.');
    const at10 = adviceOf(r, { rhythm: { tooFew: false, count: 30, medianDays: 10, lowDays: 7, highDays: 14, lastDaysAgo: 3 }, odds: null, now: NOW })!;
    const at11 = adviceOf(r, { rhythm: { tooFew: false, count: 30, medianDays: 11, lowDays: 7, highDays: 14, lastDaysAgo: 3 }, odds: null, now: NOW })!;
    expect([at10.verdict, at11.verdict]).toEqual(['Wait', 'Not sure']);
  });
  it('a release later than its usual gap says so, and still says Wait', async () => {
    const r = await at('rails-58875');
    const a = adviceOf(r, { rhythm: { tooFew: false, count: 30, medianDays: 7, lowDays: 5, highDays: 9, lastDaysAgo: 14 }, odds: null, now: NOW })!;
    expect(a.verdict).toBe('Wait');
    expect(a.why.join(' ')).toMatch(/7 days later than its usual gap/);
  });
  it('rule 26 after the held-out test: a late release still says Wait, and says how late (S2: 47 of 77 such fixes shipped within 30 days)', async () => {
    const r = await at('rails-58875');
    const a = adviceOf(r, { rhythm: { tooFew: false, count: 30, medianDays: 7, lowDays: 5, highDays: 9, lastDaysAgo: 44 }, odds: null, now: NOW })!;
    expect(a.verdict).toBe('Wait');
    expect(a.why.join(' ')).toMatch(/The next release is 37 days later than its usual gap/);
  });
  it('rule 26: too few releases, or none read yet, says Not sure (S5: 4 of 46 such fixes shipped within 30 days; held out, S2: 1 of 13)', async () => {
    const r = await at('rails-58875');
    const few = adviceOf(r, { rhythm: { tooFew: true, count: 2 }, odds: null, now: NOW })!;
    expect(few.verdict).toBe('Not sure');
    expect(few.why.join(' ')).toMatch(/Too few releases \(2\)/);
    expect(adviceOf(r, { rhythm: null, odds: null, now: NOW })!.verdict).toBe('Not sure');
  });
  it('an old open issue in a project that rarely fixes issues that old says Work around, with the counts (typescript 63769)', async () => {
    const r = await at('typescript-63769');
    const a = adviceOf(r, { rhythm: null, odds: { tooFew: false, cases: 412, inHundred: 3 }, now: NOW })!;
    expect(a.verdict).toBe('Work around');
    expect(a.why.join(' ')).toMatch(/3 in 100 of 412 issues/);
  });
  it('rule 31: Work around on an old issue says age alone tells (S5: 13 of 499 open over 30 days were fixed within 30 days); on a new one it names the project (S5: 2 of 30, against 48 of 170)', async () => {
    const r = await at('typescript-63769');
    const odds = { tooFew: false as const, cases: 412, inHundred: 3 };
    const old = adviceOf({ ...r, reportedAt: new Date(NOW.getTime() - 400 * 864e5).toISOString() }, { rhythm: null, odds, now: NOW })!;
    expect(old.why[old.why.length - 2]).toBe('Issues open this long are seldom fixed soon in any project: about 3 in 100 within 30 days.');
    const young = adviceOf({ ...r, reportedAt: new Date(NOW.getTime() - 10 * 864e5).toISOString() }, { rhythm: null, odds, now: NOW })!;
    expect(young.verdict).toBe('Work around');
    expect(young.why[young.why.length - 2]).toBe('This project seldom fixes new issues this soon.');
  });
  it('rule 35: Work around says it is advice from past cases (S5: 236 of 242 not fixed within 30 days; held out on the Jira cases of S4: 22 of 23)', async () => {
    const r = await at('typescript-63769');
    const odds = { tooFew: false as const, cases: 412, inHundred: 3 };
    for (const days of [10, 400]) {
      const a = adviceOf({ ...r, reportedAt: new Date(NOW.getTime() - days * 864e5).toISOString() }, { rhythm: null, odds, now: NOW })!;
      expect(a.verdict).toBe('Work around');
      expect(a.why[a.why.length - 1]).toBe('Not a promise: in past cases like this, over 9 in 10 were not fixed within 30 days.');
    }
  });
  it('when issues that old are often fixed soon, it does not say Work around (10 in 100 or more)', async () => {
    const r = await at('typescript-63769');
    const a = adviceOf(r, { rhythm: null, odds: { tooFew: false, cases: 120, inHundred: 10 }, now: NOW })!;
    expect(a.verdict).toBe('Not sure');
    expect(a.why.join(' ')).toMatch(/10 in 100 of 120 issues/);
    expect(a.why.join(' ')).not.toMatch(/seldom/);
  });
  it('with too few cases it does not give a verdict from odds', async () => {
    const r = await at('typescript-63769');
    expect(adviceOf(r, { rhythm: null, odds: { tooFew: true, cases: 8 }, now: NOW })!.verdict).toBe('Not sure');
  });
  it('a fix on the registry says No need to wait, with the install line (trimesh 2488)', async () => {
    const r = await at('trimesh-2488');
    const a = adviceOf(r, { rhythm: null, odds: null, now: NOW })!;
    expect(a.verdict).toBe('No need to wait');
    expect(a.why.join(' ')).toMatch(/pip install trimesh==4\.10\.1/);
  });
  it('closed as not planned says Work around (vite 24330)', async () => {
    expect(adviceOf(await at('vite-24330'), { rhythm: null, odds: null, now: NOW })!.verdict).toBe('Work around');
  });
});

describe('the dashboard gadget groups', () => {
  const at = async (name: string) => { const c = savedCase(name); return resolve(c.source, parseLink(c.asked)!, { now: NOW }); };
  it('splits tracked fixes into this week, arrived earlier with the install line, and still waiting', async () => {
    const items = [
      { workItem: 'OFDS-1', route: await at('pydantic-13993') },
      { workItem: 'OFDS-2', route: await at('rails-58875') },
      { workItem: 'OFDS-3', route: await at('typescript-63769') },
      { workItem: 'APP-7', route: await at('vite-24146') },
    ];
    const g = gadgetGroups(items, NOW);
    expect(g.week.map((x) => x.workItem)).toEqual([]);
    expect(g.earlier.map((x) => x.workItem)).toEqual(['APP-7', 'OFDS-1']);
    expect(g.earlier[1].install).toBe('pip install pydantic==2.14.2');
    expect(g.waiting.map((x) => x.workItem)).toEqual(['OFDS-2', 'OFDS-3']);
    const soon = gadgetGroups(items, new Date('2026-11-30T00:00:00Z'));
    expect(soon.week.map((x) => x.workItem)).toEqual(['APP-7']);
  });
});

// Rule 45: an advisory card reads in order. Its first stop is when the advisory was published; the fixed stop names
// the version; when that version was out before the advisory, a line says how many days before.
describe('rule 45: an advisory card explains its dates', () => {
  it('filelock GHSA-fmp2-7mgr-gp5h: published 4 Dec, 4.3.0 on PyPI 22 Nov, and a line says so', async () => {
    const { resolve: res, parseLink: pl } = await import('../src/index');
    const { savedCase } = await import('../src/fixtures');
    const c = savedCase('filelock-ghsa');
    const r = await res(c.source, pl(c.asked)!, { now: new Date(c.readAt) });
    const v = routeView(r, { presentation: false, now: new Date(c.readAt) });
    expect(v.stops[0].label).toBe('Advisory published');
    expect(v.stops[1].detail).toBe('in 4.3.0');
    expect(v.lines).toContain('The fixed version was on PyPI 13 days before the advisory was published.');
  });
  // rule 76: the registry date (22 Nov) shows after the advisory date (4 Dec) on the route, so the stop itself says
  // it came first; a reader does not need the line below the route to make sense of the order
  it('rule 76: the registry stop says it was out 13 days before the advisory', async () => {
    const { resolve: res, parseLink: pl } = await import('../src/index');
    const { savedCase } = await import('../src/fixtures');
    const c = savedCase('filelock-ghsa');
    const r = await res(c.source, pl(c.asked)!, { now: new Date(c.readAt) });
    for (const presentation of [false, true]) {
      const v = routeView(r, { presentation, now: new Date(c.readAt) });
      const reg = v.stops.find((x) => x.key === 'registry')!;
      expect(reg.detail).toMatch(/, 13 days before the advisory$/);
    }
  });
});
