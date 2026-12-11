// The film (docs/submission/between-queues/FILM.md, tools/film/shots/between-queues.mjs): Presentation view must show no
// "sample" on the examples page, which the film walks. The test failed on main 6cc5d4d9 first.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { samePair } from '../static/page/src/parts';

const ROOT = path.resolve(__dirname, '../../..');
const app = fs.readFileSync(path.join(ROOT, 'apps/between-queues/static/page/src/App.tsx'), 'utf8');

describe('the film presses', () => {
  it('in Presentation view the examples page says no "sample": the link reads "Add tickets to a project and check it live"', () => {
    const line = app.split('\n').find((l) => l.includes('onClick={makeSample}'))!;
    expect(line).toContain("presentation ? 'Add tickets to a project and check it live' : 'Make a sample and check it live'");
  });
  it('the 2:24 card sits on its own scope: a typed rules card on the film pair\'s scope would hide "Save as a check" at 0:11', () => {
    // live setup 10 Dec: a typed rules card on project = TRI matched the TRI filter pair (round 44: typed rules keep the scope match)
    const typed = { kind: 'typed', jql: 'labels = common' };
    const filter = (id: string) => ({ kind: 'filter', id });
    expect(samePair({ first: typed, second: { kind: 'typed', jql: 'labels != common' } }, { first: filter('10023'), second: filter('10024') })).toBe(true);
    expect(app).toContain("const current = checks.find((c) => sameScope(c.scope, input.scope) && samePair(c, input));");
    const shots = fs.readFileSync(path.join(ROOT, 'tools/film/shots/between-queues.mjs'), 'utf8');
    expect(shots).toContain('Narrow it: issuetype is not EMPTY');
    expect(shots).toContain(".filter({ hasText: 'issuetype is not EMPTY' })");
  });
});

// bq3 (11 Dec): the 2:12 shot held Saved checks 11 s with no edit and no check running, because the edit was a note for a
// person in a second tab. Now the shot saves the edit itself, from the Jira page around the app's frame, as the app's own
// write does (server/index.ts: PUT /rest/api/3/filter/{id} with { jql } only), and waits for the card's filter edit line.
describe('the 2:12 filter edit', async () => {
  const mod = await import('../../../tools/film/shots/between-queues.mjs');
  const shot = mod.default.shots.find((s: { from: string }) => s.from === '2:12');
  const fakeFrame = (filters: { id: string; name: string; jql: string }[], status = 200) => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetch = async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (init?.method === 'PUT') { const f = filters.find((x) => url.endsWith(`/filter/${x.id}`))!; f.jql = JSON.parse(String(init.body)).jql; }
      return { ok: status < 300, status, json: async () => ({ values: filters }) };
    };
    const frame = { page: () => ({ evaluate: async (fn: (a: unknown) => unknown, arg: unknown) => {
      const old = globalThis.fetch; (globalThis as { fetch: unknown }).fetch = fetch;
      try { return await fn(arg); } finally { globalThis.fetch = old; }
    } }) };
    return { frame, calls, filters };
  };
  it('the shot makes the edit itself: a prepare and a run, no note for a second tab', () => {
    expect(typeof shot.prepare).toBe('function');
    expect(typeof shot.run).toBe('function');
    expect(shot.note ?? '').not.toContain('second tab');
  });
  it('filterRule saves only the rule, into the filter with that exact name, from the Jira page', async () => {
    const f = fakeFrame([{ id: '7', name: 'TRI every other label (old)', jql: 'x' }, { id: '9', name: 'TRI every other label', jql: 'project = TRI AND labels != common' }]);
    const r = await mod.filterRule(f.frame, 'TRI every other label', 'project = TRI AND (labels != common OR labels is EMPTY)');
    expect(r).toMatchObject({ id: '9', jql: 'project = TRI AND labels != common' });
    const put = f.calls.find((c) => c.init?.method === 'PUT')!;
    expect(put.url).toBe('/rest/api/3/filter/9');
    expect(JSON.parse(String(put.init!.body))).toEqual({ jql: 'project = TRI AND (labels != common OR labels is EMPTY)' });
    expect((put.init!.headers as Record<string, string>)['X-Atlassian-Token']).toBe('no-check');
    expect(f.filters[0].jql).toBe('x');
  });
  it('filterRule stops on a missing filter or a refused save, and writes nothing', async () => {
    await expect(mod.filterRule(fakeFrame([]).frame, 'TRI every other label', 'a')).rejects.toThrow('0 filters are named "TRI every other label"');
    await expect(mod.filterRule(fakeFrame([{ id: '9', name: 'TRI every other label', jql: 'a' }], 403).frame, 'TRI every other label')).rejects.toThrow('HTTP 403');
  });
  it('before the shot the filter holds the repair, and the shot puts back the setup rule: nothing to undo after the take', () => {
    expect(mod.filmRules('TRI')).toEqual({ leak: 'project = TRI AND labels != common', fixed: 'project = TRI AND (labels != common OR labels is EMPTY)' });
    expect(mod.firstWrite('project = TRI AND labels != common', 'TRI')).toBe('project = TRI AND (labels != common OR labels is EMPTY)');
    expect(mod.firstWrite('project  =  TRI AND (labels != common OR labels is EMPTY)', 'TRI')).toBe(null);
    expect(() => mod.firstWrite('project = TRI AND labels = urgent', 'TRI')).toThrow('setup step 4');
  });
});

describe('the blur names', () => {
  it('Hadoop is a third party name: bq3 showed HADOOP-16300 unblurred from 1:08 to 2:04', () => {
    const marks = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/film/marks.json'), 'utf8'));
    expect(marks.words).toContain('Hadoop');
  });
});

// bq3-212 (11 Dec): the red card's "Now" row and its buttons sat under the caption box for all 6 s, and the one shot used
// 15.3 s of 12. Now the shot measures the whole red card against the caption line (_above-caption.mjs) and fails by name,
// and the one shot has room; the join keeps the last 12 s.
describe('the 2:12 red card', async () => {
  const src = fs.readFileSync(path.join(ROOT, 'tools/film/shots/between-queues.mjs'), 'utf8');
  const one = (await import('../../../tools/film/shots/between-queues-one.mjs')).default;
  it('the whole red card, Now row and buttons included, is measured above the caption box', () => {
    expect(src).toContain("import { aboveCaption } from './_above-caption.mjs';");
    expect(src).toContain("await aboveCaption(page, card, 'the red card of 2:12, with its Now row and its buttons');");
  });
  it('once red, the frame scrolls the whole card up; blank room under the page makes that scroll possible', () => {
    // rehearsal 11 Dec: with only the tabs at the top the card ran 367 to 778 against a caption line at 728 (no room left to scroll)
    expect(src).toContain("document.body.style.paddingBottom = '700px';");
    expect(src).toContain("await card.evaluate((el) => window.scrollBy({ top: el.getBoundingClientRect().top - 8, behavior: 'smooth' }));");
    expect(src.indexOf("behavior: 'smooth' }));")).toBeLessThan(src.indexOf("await aboveCaption(page, card,"));
  });
  it('before the edit the tabs sit at the top of the frame, so the card has room to grow', () => {
    expect(src).toContain("await page.evaluate(() => window.scrollBy(0, document.querySelector('.tab.on').getBoundingClientRect().top - 8));");
  });
  it('the one shot has room for the presses: 18 s, and the join keeps the last 12', () => {
    const s = one.shots[0];
    const secs = (t: string) => t.split(':').reduce((a, x) => a * 60 + Number(x), 0);
    expect(s.from).toBe('2:12');
    expect(secs(s.to) - secs(s.from)).toBe(18);
  });
});
