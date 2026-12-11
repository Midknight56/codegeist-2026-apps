// Rule 95: past the site's monthly cap, screens and Rovo make no new outside reads (GitHub, GitLab, npm, PyPI). They
// show the last good read with its time and one line from one constant. Under the cap nothing changes.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseLink, routeView, FAIR_USE_READS, FAIR_USE_BANNER, ReadError, type Source } from '@cg/engine-out-for-delivery';
import { savedCase } from '@cg/engine-out-for-delivery/fixtures';

const store = new Map<string, unknown>();
vi.mock('@forge/kvs', () => ({ kvs: { get: async (k: string) => store.get(k), set: async (k: string, v: unknown) => { store.set(k, v); }, delete: async (k: string) => { store.delete(k); } } }));
const { refresh, fresh, setReadGate } = await import('../server/routes');
const Rovo = await import('../server/rovo');

const NOW = new Date('2026-12-10T03:00:00Z');
const root = join(__dirname, '..');
function counting(src: Source) {
  const calls: string[] = [];
  return { calls, src: { get: async (url: string, etag?: string) => { calls.push(url); return src.get(url, etag); } } as Source };
}

describe('rule 95: past the cap, no new outside reads', () => {
  beforeEach(() => { store.clear(); setReadGate(async () => true); });

  it('under the cap a read goes out as before', async () => {
    const c = savedCase('gitlab-ase-mr-4378');
    const w = counting(c.source);
    const rec = await refresh(parseLink(c.asked)!, { now: NOW, src: w.src, force: true });
    expect(w.calls.length).toBeGreaterThan(0);
    expect(rec.route.couldNotRead).toBeNull();
  });

  it('past the cap, a link read before gives its last good read, 0 outside calls, and the one line', async () => {
    const c = savedCase('gitlab-ase-mr-4378');
    const t = parseLink(c.asked)!;
    const first = await refresh(t, { now: NOW, src: c.source, force: true });
    setReadGate(async () => false);
    const w = counting(c.source);
    const rec = await refresh(t, { now: new Date(NOW.getTime() + 3600_000), src: w.src, force: true });
    expect(w.calls).toEqual([]);
    expect(rec.route.couldNotRead).toBe(FAIR_USE_READS);
    expect(rec.route.readAt).toBe(first.route.readAt);
    // the card says the line and the time of the last good read
    const v = routeView(rec.route, { presentation: false, now: NOW });
    expect(v.couldNotRead).toContain(FAIR_USE_READS);
    expect(v.couldNotRead).toMatch(/Showing the last good read, from 10 Dec 2026/);
  });

  it('past the cap, a link never read is refused with the same line, and 0 outside calls', async () => {
    setReadGate(async () => false);
    const c = savedCase('gitlab-ase-mr-4378');
    const w = counting(c.source);
    const e = await refresh(parseLink(c.asked)!, { now: NOW, src: w.src }).catch((x) => x);
    expect(e).toBeInstanceOf(ReadError);
    expect(e.kind).toBe('limit');
    expect(e.message).toContain(FAIR_USE_READS);
    expect(w.calls).toEqual([]);
  });

  it('the panel and Rovo path (a stored read older than its age) makes 0 outside calls past the cap', async () => {
    const c = savedCase('gitlab-ase-mr-4378');
    const t = parseLink(c.asked)!;
    await refresh(t, { now: new Date(Date.now() - 3 * 3600_000), src: c.source, force: true });
    setReadGate(async () => false);
    const rec = await fresh(t, 5 * 60_000);
    expect(rec.route.couldNotRead).toBe(FAIR_USE_READS);
    const answer = await Rovo.whereIsTheFix({ lookUp: async () => ({ route: rec.route, rhythm: rec.rhythm, odds: rec.odds }), now: () => NOW } as any, { link: c.asked });
    expect(answer).toContain(FAIR_USE_READS);
    expect(answer).toContain(`"readAt":"${rec.route.readAt}"`);
  });

  it('every outside read in the server goes through refresh: fetch only in the reader (and the development self check)', () => {
    const files = readdirSync(join(root, 'server')).filter((f) => f.endsWith('.ts'));
    const fetching = files.filter((f) => /forgeFetch\(|\bfetch\(/.test(readFileSync(join(root, 'server', f), 'utf8')));
    expect(fetching.sort()).toEqual(['proof.ts', 'reader.ts']);
    const sources = files.filter((f) => f !== 'reader.ts' && /cachedSource\(|rawSource\(/.test(readFileSync(join(root, 'server', f), 'utf8')));
    expect(sources).toEqual(['routes.ts']);
  });

  it('a sweep check, which passed its own meter gate with 7.5 set aside, is not stopped a second time', async () => {
    setReadGate(async () => false);
    const c = savedCase('gitlab-ase-mr-4378');
    const w = counting(c.source);
    const rec = await refresh(parseLink(c.asked)!, { now: NOW, src: w.src, force: true, ungated: true });
    expect(w.calls.length).toBeGreaterThan(0);
    expect(rec.route.couldNotRead).toBeNull();
    const src = readFileSync(join(root, 'server', 'index.ts'), 'utf8');
    const check = src.slice(src.indexOf('await runCheck(d,'), src.indexOf('await chainNext(d, key);'));
    expect(check).toMatch(/checkTarget\(checkPorts\(\), key\)/);
    expect(src).toMatch(/refresh\(t, \{ ungated: true \}\)/);
  });

  it('the app wires the gate to the site meter', () => {
    const src = readFileSync(join(root, 'server', 'index.ts'), 'utf8');
    expect(src).toMatch(/setReadGate\(async \(\) => \(await meter\.check\(\)\)\.ok\)/);
  });

  it('one constant for the line, and the page banner says the same as the engine', () => {
    expect(FAIR_USE_READS).toBe('Monthly fair use reached. New reads resume next month.');
    expect(FAIR_USE_BANNER).toContain('new reads');
    const app = readFileSync(join(root, 'static', 'ui', 'src', 'App.tsx'), 'utf8');
    expect(app).toContain(FAIR_USE_BANNER);
  });
});

describe('rule 95: Atlassian filters work item events before the app runs', () => {
  const yml = readFileSync(join(root, 'manifest.yml'), 'utf8');
  const trig = yml.slice(yml.indexOf('  trigger:'), yml.indexOf('  scheduledTrigger:'));
  const expr = (trig.match(/expression: (.+)/) ?? [])[1] ?? '';
  // the expression is a subset of Jira expressions; this one is also plain JavaScript, so the test runs it
  const passes = (event: unknown) => new Function('event', `return (${expr});`)(event) as boolean;
  const upd = (...fields: string[]) => ({ eventType: 'avi:jira:updated:issue', changelog: { items: fields.map((f) => ({ field: f, fieldId: f })) } });

  it('one trigger key, the same four events, and a filter that lets the event through when it cannot be read', () => {
    expect(trig.match(/- key:/g)?.length).toBe(1);
    expect(trig).toContain('key: out-for-delivery-links');
    for (const e of ['created:issue', 'updated:issue', 'commented:issue', 'deleted:issue']) expect(trig).toContain(`avi:jira:${e}`);
    expect(trig).toContain('ignoreSelf: true');
    expect(trig).toContain('onError: RECEIVE_AND_LOG');
    expect(expr).not.toBe('');
  });

  it('passes every new item, comment and delete, and a change to the summary or the description', () => {
    expect(passes({ eventType: 'avi:jira:created:issue' })).toBe(true);
    expect(passes({ eventType: 'avi:jira:commented:issue' })).toBe(true);
    expect(passes({ eventType: 'avi:jira:deleted:issue' })).toBe(true);
    expect(passes(upd('description'))).toBe(true);
    expect(passes(upd('summary'))).toBe(true);
    expect(passes(upd('priority', 'description'))).toBe(true);
  });

  it('drops a change that touches neither (priority, status, assignee, labels), where the app would read nothing new', () => {
    expect(passes(upd('priority'))).toBe(false);
    expect(passes(upd('status', 'resolution'))).toBe(false);
    expect(passes(upd('assignee'))).toBe(false);
    expect(passes(upd('labels'))).toBe(false);
    expect(passes({ eventType: 'avi:jira:updated:issue', changelog: null })).toBe(false);
  });

  it('the app reads only the summary, the description and the comments, so the filter drops no real link', () => {
    const jira = readFileSync(join(root, 'server', 'jira.ts'), 'utf8');
    // the link finder (with who wrote it) and the quoted lines (with the project's type): no other text is read
    expect(jira).toMatch(/\?fields=summary,description,comment,creator&expand=changelog`/);
    expect(jira).toMatch(/\?fields=summary,description,comment,project`/);
  });
});

describe('rule 95: help, the write-up and the judge guide say what happens past the monthly cap', () => {
  const sub = (f: string) => readFileSync(join(root, '..', '..', 'docs', 'submission', 'out-for-delivery', f), 'utf8');
  for (const f of ['help.md', 'devpost.md', 'JUDGES-MORE.md']) {
    it(`${f} gives the one line and says the last good read shows with its time`, () => {
      const s = sub(f);
      expect(s).toContain(FAIR_USE_READS);
      expect(s).toMatch(/last good read[^.]*time/i);
    });
  }
});
