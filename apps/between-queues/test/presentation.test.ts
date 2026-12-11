// Presentation view (docs/BUILD.md): with it on, no outside name may reach the screen.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { words, OUTSIDE_NAMES, EXAMPLES, GROUP_WORDS, plainLabel, ownRunNote } from '../static/page/src/words';
import { publicLabel } from '../server/core';

const src = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

describe('Presentation view', () => {
  it('its words hold no outside name and no sample label', () => {
    const text = JSON.stringify([words(true), EXAMPLES, GROUP_WORDS, publicLabel(4, true)]);
    for (const n of OUTSIDE_NAMES) expect(text, n).not.toContain(n);
    expect(text).not.toMatch(/\bsample\b|\btest\b|made up/i);
  });
  it('the page and the server write no outside name except through words()', () => {
    for (const f of ['static/page/src/App.tsx', 'server/core.ts', 'server/sample.ts']) {
      for (const n of OUTSIDE_NAMES) expect(src(f), `${f}: ${n}`).not.toContain(n);
    }
  });
  it('a check saved before it was turned on loses its sample label on screen too', () => {
    expect(plainLabel('The sample project BQ split', true)).toBe('The project BQ split');
    expect(plainLabel('The sample project BQ', true)).toBe('The project BQ');
    expect(plainLabel('The sample project BQ split', false)).toBe('The sample project BQ split');
    const app = src('static/page/src/App.tsx');
    expect(app).toMatch(/<h3>\{plainLabel\(c\.name, presentation\)\}<\/h3>/);
    expect(app).toMatch(/plainLabel\(c\.scope\.label \|\| c\.scope\.jql, presentation\)/);
  });
  it("the person's own run is named against the run that came after it: the edit check or the daily run", () => {
    expect(ownRunNote('Dec 9, 10:21 AM', true)).toBe('Your own last run, Dec 9, 10:21 AM, before the edit was checked:');
    expect(ownRunNote('Dec 9, 10:21 AM', false)).toBe('Your own last run, Dec 9, 10:21 AM, before the daily run:');
    expect(src('static/page/src/App.tsx')).toMatch(/ownRunNote\(/);
  });
  it('off, the credit names the source, its authors and the licence', () => {
    const w = words(false);
    expect(w.credit).toMatch(/Montgomery/);
    expect(w.sourceLong).toMatch(/Hugging Face/);
    expect(w.credit).toMatch(/Attribution 4\.0/);
  });
  it('the sample makes Jira names with no sample label, so a filmed Jira screen shows none', () => {
    const s = src('server/sample.ts');
    expect(s).toMatch(/`\$\{key\} every other label`/);
    expect(s).not.toMatch(/SAMPLE_LABEL|cg-sample/); // a marker label would fill the empty labels the sample is about
    expect(s).not.toMatch(/\$\{key\}[^`]*sample/i);
  });
});

describe('a third kind of rule: a split on a number field', () => {
  it('"Small work, and big work" splits the public sprint by estimate, and the tickets with no estimate are in neither queue', async () => {
    const { parseJql, evaluate } = await import('@cg/engine-between-queues');
    const { publicTickets, PUBLIC_SPRINTS } = await import('@cg/engine-between-queues/fixtures');
    const ex = EXAMPLES.find((e) => e.id === 'estimate');
    expect(ex, 'an estimate example').toBeTruthy();
    expect(ex!.first).toBe('"Story Points" < 5');
    expect(ex!.second).toBe('"Story Points" >= 5');
    const tickets = publicTickets(ex!.sprintId);
    const run = (rule: string) => { const p = parseJql(rule); if (!p.ok) throw new Error(p.reason); return tickets.filter((t) => { const e = evaluate(p.node, t); return e.ok && e.match; }).map((t) => t.key); };
    const a = run(ex!.first), b = run(ex!.second);
    const neither = tickets.map((t) => t.key).filter((k) => !a.includes(k) && !b.includes(k));
    const noEstimate = PUBLIC_SPRINTS.find((s) => s.sprintId === ex!.sprintId)!.tickets.filter((t) => t.points == null).map((t) => t.key);
    expect(neither.sort()).toEqual(noEstimate.sort());
    expect(neither.length).toBeGreaterThan(0);
    expect(a.filter((k) => b.includes(k))).toEqual([]);
  });
});
