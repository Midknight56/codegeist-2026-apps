// Round 46 (round 45: A 18, B 17). Each test failed on main cbb5dfc2 first.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

const ROOT = path.resolve(__dirname, '../../..');
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const S = 'docs/submission/between-queues';
const dev = read(`${S}/devpost.md`);
const app = read('apps/between-queues/static/page/src/App.tsx');

describe('round 46: step 4 is true on a service desk too (judge A)', () => {
  it('the desk repair has a Copy the rule link under the rule, not a second filled button', () => {
    const desk = app.slice(app.indexOf('function DeskCoverage'));
    const pre = desk.indexOf('<pre className="rule big">{c.repair.queue}</pre>');
    const link = desk.indexOf('<button className="link" onClick={async () => setDeskCopied(');
    expect(pre).toBeGreaterThan(0);
    expect(link).toBeGreaterThan(pre);
    expect(desk.slice(link, link + 400)).toContain('>Copy the rule</button>');
  });
  it('no step list says the same button on every site; each says what step 4 does on a service desk', () => {
    for (const f of [`${S}/devpost.md`, 'apps/between-queues/JUDGES.md', `${S}/help.md`]) {
      const t = read(f);
      expect(t, f).not.toMatch(/same button on every site/);
      expect(t, f).toMatch(/On a service desk[^.]*Copy the rule/);
    }
  });
});

describe('round 46: one ticket, one time, in every record (judge B)', () => {
  it('no file says BQL-11 was made at 2:03 PM or shown at 2:17 PM', () => {
    for (const f of [`${S}/devpost.md`, `${S}/PROOF.md`, 'apps/between-queues/JUDGES.md', `${S}/help.md`, `${S}/gallery/CAPTIONS.md`, `${S}/TEST-RUN.md`]) {
      expect(read(f), f).not.toMatch(/2:03 PM|2:17 PM|BQL-11 made|BQL-11 at/);
    }
  });
});

describe('round 46: the first screen of text (both judges)', () => {
  const opening = dev.split('\n').find((l) => l.startsWith('For the triage lead'))!;
  // round 47: the words moved to the paragraph right after the opener (round-47.test.ts)
  it('the paragraph after the opening says what a queue and its rule are', () => {
    const next = dev.split('\n')[dev.split('\n').indexOf(opening) + 2];
    expect(next).toMatch(/queue[^.]*a list a team works from/);
    expect(next).toMatch(/rule/);
  });
  it('the Words line and the timing are not on the first screen: both come after the criteria block', () => {
    const crit = dev.indexOf('## Judging criteria at a glance');
    expect(dev.indexOf('Words: ')).toSatisfy((i: number) => i < 0 || i > crit);
    expect(dev.indexOf('When it runs is the first line under Honest limits')).toBeGreaterThan(crit);
  });
  it('no Honest limits bullet is over 60 words', () => {
    const lim = dev.slice(dev.indexOf('## Honest limits'), dev.indexOf('## Built with'));
    for (const b of lim.split('\n').filter((l) => l.startsWith('- '))) expect(b.split(/\s+/).length, b.slice(0, 60)).toBeLessThanOrEqual(60);
  });
  it('the owner floor: at least 2,000 words and 9 pictures', () => {
    expect(dev.split(/\s+/).filter(Boolean).length).toBeGreaterThanOrEqual(2000);
    expect((dev.match(/^!\[/gm) ?? []).length).toBeGreaterThanOrEqual(9);
  });
});

describe('round 46: innovation leads with what no named tool does (judge B)', () => {
  it('the criteria paragraph and the table lead with the prediction and the tested repair; finding comes after', () => {
    const p = dev.split('\n').find((l) => l.startsWith('**Innovation/Idea.**'))!;
    expect(p.indexOf('where tickets not made yet will land')).toBeGreaterThan(0);
    expect(p.indexOf('where tickets not made yet will land')).toBeLessThan(p.indexOf('in no queue'));
    expect(p).toMatch(/tests? (a|the) repair on the same tickets/);
    const head = dev.split('\n').find((l) => l.startsWith('| | '))!.split('|').map((x) => x.trim()).filter(Boolean);
    // the first column stays "Reads the queues' rules" (round 43, judge A's 4); the prediction and the tested repair come next
    expect(head[1]).toMatch(/tickets not made yet/);
    expect(head[2]).toMatch(/tests it on the same tickets/);
    expect(head.findIndex((h) => /in no queue/.test(h))).toBeGreaterThan(2);
  });
  it('the Marketplace search names its limit in its first sentence', () => {
    const l = dev.split('\n').find((x) => /Marketplace by hand/.test(x))!;
    // round 48 (judge A): the limit first, then one search per sentence (round-48.test.ts)
    expect(l.split('. ')[0]).toMatch(/three times on 10 December 2026, so it is not a full survey/);
  });
});

describe('round 46: real versus built, early (judge B)', () => {
  it('the "Real, and what we built" paragraph sits before the first live gallery picture', () => {
    expect(dev.indexOf('**Real, and what we built.**')).toBeGreaterThan(0);
    expect(dev.indexOf('**Real, and what we built.**')).toBeLessThan(dev.indexOf('](gallery/15-'));
  });
});

describe('round 46: gallery 12 is the step 4 picture for a service desk (retaken on 8.9.0)', () => {
  it('its alt text and caption name the copy step and quote the line the app prints', () => {
    const said = "Copied. In Jira, add it as a new queue under the service desk's Queues.";
    expect(app).toContain(`"${said}"`);
    const alt = dev.split('\n').find((l) => l.includes('](gallery/12-service-desk-repaired.png)'))!;
    const cap = read(`${S}/gallery/CAPTIONS.md`).split('\n').find((l) => l.startsWith('| 12-service-desk-repaired.png'))!;
    for (const t of [alt, cap]) { expect(t).toMatch(/step 4 on a service desk/i); expect(t).toContain(said); }
  });
});
