// Round 45 (round 44: A 19, B 17). Each test failed on main ba03b490 first.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { scopeText, deskRepairLine } from '../static/page/src/parts';

const ROOT = path.resolve(__dirname, '../../..');
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const S = 'docs/submission/between-queues';
const dev = read(`${S}/devpost.md`);
const app = read('apps/between-queues/static/page/src/App.tsx');
const parts = read('apps/between-queues/static/page/src/parts.tsx');
const STEPS = JSON.parse(/function Steps[\s\S]*?(\[[^\]]+\])/.exec(parts)![1].replace(/'/g, '"')) as string[];
const DOCS = [`${S}/devpost.md`, 'apps/between-queues/JUDGES.md', `${S}/help.md`, 'apps/between-queues/README.md'];
// round 46: the one timing statement is two short sentences (both judges asked for short limits)
export const TIMING = 'A saved check runs when you save it, and again the moment one of its saved filters is edited. Anything else, such as a service desk queue edit, waits for the daily run.';

/** Each run of numbered lines ("1. ", "2. ", ...), as the leading name of each item. */
function lists(t: string): string[][] {
  const out: string[][] = []; let cur: string[] = [];
  for (const l of t.split('\n')) {
    const m = /^(\d+)\. (.*)$/.exec(l);
    if (m) { if (m[1] === '1' && cur.length) { out.push(cur); cur = []; } cur.push(m[2].replace(/\*\*/g, '').replace(/^Press "/, '').replace(/^Press /, '')); }
    else if (!/^\s+\S/.test(l) && l.trim() !== '' && cur.length) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out;
}

describe('round 45 item 1: every step list is the step bar, in order', () => {
  it('the step bar has 4 names', () => expect(STEPS).toEqual(['See the gap', 'Preview the repair', 'Save as a check', 'Use this repair']));
  for (const f of DOCS) it(f, () => {
    const steps = lists(read(f)).filter((l) => [...STEPS, 'Open it'].some((n) => l[0].startsWith(n)));
    for (const l of steps) expect(l.map((x) => STEPS.find((n) => x.startsWith(n)) ?? x.slice(0, 30)), f).toEqual(STEPS);
  });
  it('the write-up has its step list twice: the 60 second path and how it works, and "Open it" has no number', () => {
    expect(lists(dev).filter((l) => l[0].startsWith('See the gap'))).toHaveLength(2);
    expect(dev).not.toMatch(/^\d+\. Open it/m);
    expect(dev).toMatch(/^Open it\. .*Then the four steps of the bar:$/m);
  });
});

describe('round 45 item 2: the Marketplace bonus only with its link', () => {
  for (const f of [`${S}/devpost.md`, `${S}/devpost-paste.md`]) it(f, () => {
    for (const l of read(f).split('\n').filter((x) => /Best Marketplace/i.test(x))) expect(l).toMatch(/marketplace\.atlassian\.com\/apps\/|ecosystem\.atlassian\.net\/(browse|servicedesk)\//);
  });
});

describe('round 45 item 3: one timing sentence, word for word', () => {
  for (const f of [`${S}/devpost.md`, 'apps/between-queues/JUDGES.md', `${S}/help.md`, `${S}/PROOF.md`]) it(f, () => {
    const t = read(f);
    expect(t, f).toContain(TIMING);
    expect(t, f).not.toMatch(/caught on the next daily run|whose reach is|Once a day the app also runs/);
  });
  it('the write-up says it once, and points to it from step 3', () => {
    expect(dev.split(TIMING)).toHaveLength(2);
    expect(dev.slice(dev.indexOf('## Honest limits')).split('\n').find((l) => l.startsWith('- '))).toMatch(new RegExp(`^- ${TIMING.replace(/[.;,()]/g, '\\$&')}`));
    expect(dev).toMatch(/^3\. Save as a check\. .*When it runs is the first line under Honest limits\./m);
  });
});

describe('round 45 item 5: one scope form on every screen', () => {
  it('a live check shows its rule, whatever label it came with', () => {
    for (const label of ['BQL', 'project = BQL', 'The sample project BQL', 'The project BQL']) expect(scopeText({ scopeLabel: label, scopeJql: 'project = BQL' })).toBe('project = BQL');
    expect(scopeText({ scopeLabel: 'XWiki 16.10.0', scopeJql: null })).toBe('XWiki 16.10.0');
  });
  it('the page renders the scope only through it', () => {
    expect(app).toContain("<div className=\"scope-name\">{answer ? scopeText(answer) : '…'}</div>");
    expect(app).not.toMatch(/\{answer\??\.scopeLabel/);
    // a saved check made from a live check is named by the same rule (still 09 said "The sample project BQL split")
    expect(app).toContain(': `${input.scope.jql || input.scope.label} split`;');
  });
});

describe('round 45 item 6: one plain line above the service desk repair, from the result', () => {
  it('uses the counts', () => {
    expect(deskRepairLine(16, { none: 0, both: 0 })).toBe('16 open requests match no team queue. This rule for a new catch all queue takes all 16, and no request a team queue already shows.');
    expect(deskRepairLine(1, { none: 0, both: 0 })).toBe('1 open request matches no team queue. This rule for a new catch all queue takes it, and no request a team queue already shows.');
    expect(deskRepairLine(5, { none: 1, both: 2 })).toBe('5 open requests match no team queue. This rule for a new catch all queue takes 4 of them, and 2 requests a team queue already shows.');
  });
  it('sits above the rule on the page', () => {
    const at = app.indexOf('<p className="desk-plain"><b>{deskRepairLine(c.none.length, c.repair.after)}</b></p>');
    expect(at).toBeGreaterThan(app.indexOf('<h4>The repair: one new queue for every request no team queue takes</h4>'));
    expect(at).toBeLessThan(app.indexOf('<pre className="rule big">{c.repair.queue}</pre>'));
  });
  it('the write-up says the test desk in one line under gallery 12 and 17', () => {
    const LINE = "4 of the 5 team queues match no open request, and Jira's own search misses the 2 with an empty Region";
    for (const g of ['gallery/12-service-desk-repaired.png)', 'gallery/17-live-desk-jira-not-search-vs-app.png)']) {
      const after = dev.slice(dev.indexOf(g) + g.length).split('\n').filter((l) => l.trim())[0];
      expect(after, g).toContain(LINE);
    }
    const rec = JSON.parse(read(`${S}/raw/desk-not-search-dev-2026-12-10.json`));
    expect(Object.values(rec.teamQueues).filter((n) => n === 0)).toHaveLength(4);
    expect(Object.keys(rec.teamQueues)).toHaveLength(5);
  });
});

describe('round 45 item 7: step 4 says the confirm box, with no 5th step', () => {
  it('devpost and JUDGES', () => {
    expect(dev).toMatch(/^4\. \*\*Use this repair\.\*\* .*opens a confirm box before it writes to Jira \(gallery 09\)/m);
    expect(read('apps/between-queues/JUDGES.md')).toMatch(/^4\. Press "Use this repair"\. .*opens a confirm box before it writes to Jira \(\[gallery 09/m);
  });
});
