// Rules 51 to 53: what a skimming judge reads first in the write-up (docs/submission/out-for-delivery/devpost.md).
// Rule 51: the opening is a live wake the app made, said plainly to be on the development site; the problem, the wake
// picture and how to try it come before any study code; Potential Impact keeps three numbers and no derivation.
// Rule 52: the comparison table has no empty cell, and Innovation says in one sentence what is new against Dependabot.
// Rule 53: the pitch says that a coding agent's Model Context Protocol access needs an administrator to turn it on.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const d = readFileSync(resolve(__dirname, '../../../docs/submission/out-for-delivery/devpost.md'), 'utf8');
const section = (h: string) => { const a = d.indexOf(`## ${h}`); const b = d.indexOf('\n## ', a + 3); return d.slice(a, b < 0 ? undefined : b); };

describe('rule 51 (changed by rule 59): the studies come later', () => {
  it('no study code (S1 to S8) before the Evidence table', () => {
    const before = d.slice(0, d.indexOf('## Evidence'));
    expect(before.match(/\bS[1-8]\b/g) ?? []).toEqual([]);
  });
});

// Rule 59: the write-up opens with the problem and who it is for, in two plain paragraphs with no test log (no work item
// key, no timing); then the wake picture with one line under it; the live waits MP-10 and MP-11 are in Evidence only.
// Potential Impact puts its caveat beside its numbers and says what they mean for one team.
describe('rule 59: the opening is the problem and who it is for', () => {
  const blocks = d.split('\n\n').map((x) => x.trim()).filter(Boolean);
  const pic = blocks.findIndex((x) => x.startsWith('!['));
  // rule 70: one bold sentence says what the app does, before the two paragraphs
  const bold = blocks[1];
  const tryAt = blocks.findIndex((x) => x.startsWith('## Try it'));
  const before = blocks.slice(2, tryAt);
  it('rule 73: "Try it" comes before the first picture, and its steps start from "Blocked by" in a work item', () => {
    expect(tryAt).toBeGreaterThan(1);
    expect(tryAt).toBeLessThan(pic);
    expect(blocks[tryAt + 1]).toMatch(/Blocked by/);
  });
  it('rule 79: the problem paragraph gives the measured share, not "often", and calls the kept patch one example', () => {
    expect(before[0]).not.toMatch(/often keeps/);
    expect(before[0]).toMatch(/31 of the 670 waiting work items/);
    expect(before[0]).toMatch(/11 of those 31 still had no comment/);
    expect(before[0]).toMatch(/In one example, /);
  });
  it('rule 90: the problem paragraph joins "teams often wait" with "rare for one team" in one sentence', () => {
    const joined = before[0].split(/(?<=\.) /).find((x) => /many teams/.test(x)) ?? '';
    expect(joined).toMatch(/common across many teams/);
    expect(joined).toMatch(/rare for any one team: 24 of the 170 projects/);
  });
  it('rule 73: the second paragraph says in plain words what a stop is and what a wake does', () => {
    expect(before[1]).toMatch(/four stops: reported, fixed, in a release, and on the registry/);
    expect(before[1]).toMatch(/wakes the work item: it comments/);
  });
  it('rule 70: the first line is one bold sentence that says what the app does', () => {
    expect(bold).toMatch(/^\*\*[^*]+\.\*\*$/);
    expect(bold).toMatch(/wakes your Jira work item/);
  });
  it('two plain paragraphs before "Try it": the problem, then who it is for; no key, no timing', () => {
    expect(before.length).toBe(2);
    expect(before[0]).toMatch(/Jira/);
    expect(before[1]).toMatch(/It is for software teams/);
    for (const p of before) {
      expect(p).not.toMatch(/\b[A-Z][A-Z0-9]+-\d+\b/);
      expect(p).not.toMatch(/seconds?\b/);
    }
  });
  it('one line under the picture says what the picture shows, with no key and no timing', () => {
    const line = blocks[pic + 1];
    expect(line.split('\n').length).toBe(1);
    expect(line).toMatch(/woke|wake/);
    expect(line).not.toMatch(/\b[A-Z][A-Z0-9]+-\d+\b|seconds?\b/);
  });
  it('MP-10 and MP-11 are only in the Evidence table', () => {
    const before = d.slice(0, d.indexOf('## Evidence'));
    expect(before).not.toMatch(/MP-1[01]/);
    expect(section('Evidence')).toMatch(/MP-10 and MP-11/);
  });
  it('Potential Impact: the caveat sits beside 31 of 670 and about 72, and one line says what it means for one team', () => {
    const p = section('Potential Impact');
    for (const s of ['31 of the 670', 'about 72', 'floor', '11', '32.4 days', '24 of the 170 projects']) expect(p, s).toContain(s);
    for (const s of ['21 + 10', '1,541']) expect(p, s).not.toContain(s);
    const sentence = p.split(/(?<=\.)\s/).find((x) => /about 72/.test(x))!;
    expect(sentence).toMatch(/floor/);
  });
});

// the comparison table only: the rows under its "| Tool |" header, up to the first line that is not a row
const compareTable = () => {
  const inn = section('Innovation/Idea');
  const out: string[] = [];
  for (const l of inn.slice(inn.indexOf('| Tool |')).split(/\r?\n/)) { if (!l.startsWith('| ')) break; out.push(l); }
  return out;
};
const compareHead = () => compareTable().slice(0, 1);
const compareRows = () => compareTable().slice(2);

describe('rule 52: the comparison is complete and says what is new', () => {
  it('every row of the comparison table fills every cell', () => {
    const rows = compareRows().concat(compareHead());
    expect(rows.length).toBeGreaterThanOrEqual(8);
    for (const r of rows) {
      const cells = r.split('|').slice(1, -1).map((c) => c.trim());
      expect(cells.length, r).toBe(6);
      expect(cells.filter((c) => !c), r).toEqual([]);
    }
  });
  it('one sentence says what is new against Dependabot: it runs from a waiting work item to a release', () => {
    expect(section('Innovation/Idea')).toMatch(/Dependabot[^.]*\. [^.]*other way[^.]*waiting work item[^.]*release/);
  });
});

describe('rule 53: the agent claim names its setup', () => {
  it('the Model Context Protocol sentence says an administrator turns it on', () => {
    const s = d.split(/(?<=\.)\s/).find((x) => /Model Context Protocol/.test(x) && /coding agent/.test(x))!;
    expect(s).toBeTruthy();
    expect(s).toMatch(/administrator/);
  });
});

// Rule 54 (moved by rule 61): the answers that depend on a live fix (OFDS-3, the gadget) are in Appendix E, "may vary",
// and hold on any day: both answers, with what decides between them, and no day-bound example in the walk itself.
const j = readFileSync(resolve(__dirname, '../JUDGES.md'), 'utf8');
const jm = readFileSync(resolve(__dirname, '../../../docs/submission/out-for-delivery/JUDGES-MORE.md'), 'utf8');
const partOf = (t: string, h: string) => { const a = t.indexOf(`## ${h}`); const b = t.indexOf('\n## ', a + 3); return a < 0 ? '' : t.slice(a, b < 0 ? undefined : b); };
const part = (h: string) => partOf(j, h) || partOf(jm, h);
describe('rule 54: the judge guide holds on any day', () => {
  // rule 74: one table in JUDGES.md now holds the answers that change with the day
  const e = part('Answers that change with the day');
  it('OFDS-3 names both answers and no date of a read', () => {
    const s = e.split(/\r?\n/).filter((l) => /OFDS-3/.test(l)).join(' ');
    for (const w of ['"Fixed"', '"On the registry"', 'Either answer is right']) expect(s, w).toContain(w);
  });
  it('the gadget says the Vite work item moves when a Vite release holds its fix', () => {
    expect(e).toMatch(/Vite work item/);
    expect(e).toMatch(/Once a release holds it: under the arrived fixes/);
    expect(j).not.toMatch(/Wait or work around\?/);
  });
});

// Rule 61: the judge guide's main path is 3 steps a person who is not an administrator can run, with "Blocked by" as
// the way in; the rest is a short "also try" list; every answer that changes with the day is in Appendix E.
describe('rule 61: a short judge guide', () => {
  const quick = part('The quick path');
  it('the quick path is 3 steps, "Blocked by" first, with no step for an administrator', () => {
    const steps = quick.split('\n').filter((l) => /^\d+\. /.test(l));
    expect(steps.length).toBe(3);
    expect(quick).toContain('Blocked by https://github.com/pydantic/pydantic/issues/13993');
    for (const st of steps) expect(st).not.toMatch(/admin/i);
  });
  it('"Also try" is a short list that points into the walk', () => {
    const items = part('Also try').split('\n').filter((l) => l.startsWith('* '));
    expect(items.length).toBeGreaterThanOrEqual(4);
    expect(items.length).toBeLessThanOrEqual(8);
    for (const it of items) { expect(it.length, it).toBeLessThanOrEqual(170); expect(it, it).toMatch(/\(B\d+/); }
  });
  it('rule 74 (replaces "at most 25 lines before the appendices"): JUDGES.md is under 40 lines in all', () => {
    expect(j.trim().split(/\r?\n/).length).toBeLessThan(40);
  });
  it('the walk holds no answer of one day; those are in the day table', () => {
    const b = part('Appendix B');
    expect(b).not.toMatch(/numbers of 9 Dec|read on our development site at|on 9 Dec 2026\)/);
    expect(part('Answers that change with the day')).toMatch(/9 Dec 2026/);
  });
  it('an open issue\'s verdict reads "Likely a long wait" (rule 56), never "Work around." on a card', () => {
    expect(j + jm).not.toMatch(/Work around\./);
    expect(jm).toMatch(/Likely a long wait/);
  });
});

// Rule 60: every row of the comparison table has its own line in SOURCES.md, named the same, with a quote, the day it
// was read and a link.
describe('rule 60: each comparison row has a dated quote in SOURCES', () => {
  const src = readFileSync(resolve(__dirname, '../../../docs/submission/out-for-delivery/SOURCES.md'), 'utf8');
  const part = src.slice(src.indexOf('## The comparison table'), src.indexOf('\n## ', src.indexOf('## The comparison table') + 3));
  const tools = compareRows().map((l) => l.split('|')[1].trim()).filter((t) => !/Out for Delivery/.test(t));
  it('seven tools, each with a row: quote, day read, link', () => {
    expect(tools.length).toBe(11); // rule 77: Exalate, Unito, Jira automation incoming webhook and Dependabot alerts added
    for (const t of tools) {
      const row = part.split('\n').find((l) => l.startsWith(`| ${t} |`));
      expect(row, t).toBeTruthy();
      const cells = row!.split('|').slice(1, -1).map((c) => c.trim());
      expect(cells.length, t).toBe(4);
      expect(cells[1], t).toMatch(/"[^"]{12,}"/);
      expect(cells[2], t).toMatch(/^\d{1,2} [A-Z][a-z]{2} 20\d\d$/);
      expect(cells[3], t).toMatch(/https:\/\//);
    }
  });
});

describe('rule 66: the headline case side by side, each tool against what the app proves', () => {
  const inn = section('Innovation/Idea');
  const at = inn.indexOf('| What you use | What it tells you about aiohttp pull request 13830 |');
  it('a table of what each tool says about aiohttp 13830, with the app last and the proof', () => {
    expect(at).toBeGreaterThan(-1);
    const rows = inn.slice(at).split('\n').filter((l) => l.startsWith('| ')).slice(2);
    expect(rows.length).toBeGreaterThanOrEqual(5);
    expect(rows.at(-1)).toMatch(/Out for Delivery/);
    expect(rows.at(-1)).toMatch(/3\.14\.4/);
    expect(rows.at(-1)).toMatch(/5 Oct 2026/);
    for (const t of ['GitHub release watching', 'semantic-release', 'Link preview']) expect(rows.some((r) => r.includes(t)), t).toBe(true);
  });
});

describe('rule 67: Design leads with the panel inside the work item, the main place', () => {
  const d = section('Design');
  it('the first picture is the live panel capture, and the first sentence says where people use the app', () => {
    const pics = [...d.matchAll(/\(stills\/([^)]+)\)/g)].map((m) => m[1]);
    expect(pics[0]).toBe('15-the-panel-on-a-woken-work-item-live-capture.png');
    const first = d.replace(/^[\s\S]*?\.png\)\s*/, '').split(/\.\s/)[0];
    expect(first).toMatch(/work item/);
    expect(first).toMatch(/panel/);
  });
  it('the two error pictures are in the section', () => {
    expect(d).toContain('stills/22-a-wrong-number-is-refused.png');
    expect(d).toContain('stills/23-a-failed-read-keeps-the-last-good-read.png');
  });
});

describe('rule 74: JUDGES.md is the quick path and one table of the answers that change with the day', () => {
  it('two sections only: the quick path and the day table, then a pointer to JUDGES-MORE.md', () => {
    const heads = [...j.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
    expect(heads).toEqual(['The quick path: 3 steps, about 2 minutes', 'Answers that change with the day']);
    expect(j).toContain('docs/submission/out-for-delivery/JUDGES-MORE.md');
    expect(j.split(/\r?\n/).length).toBeLessThan(40);
  });
  it('the day table has a row for each thing that can change', () => {
    const rows = part('Answers that change with the day').split(/\r?\n/).filter((l) => l.startsWith('| ') && !l.startsWith('| ---') && !l.startsWith('| What you look at'));
    expect(rows.length).toBe(4);
  });
});

// Rule 82: the write-up's first steps and the judge guide say where the install link is.
describe('rule 82: both say where the install link is', () => {
  const line = 'The install link is in the Devpost "Try it out" field.';
  it('the write-up says it in step 1 of "Try it", and JUDGES.md says it in the quick path', () => {
    const d = readFileSync(resolve(__dirname, '../../../docs/submission/out-for-delivery/devpost.md'), 'utf8');
    const step1 = d.split(/\r?\n/).find((l) => l.startsWith('1. '))!;
    expect(step1).toContain(line);
    expect(part('The quick path')).toContain(line);
  });
});

// Rule 83: the Innovation text says plainly that the advice on an open issue is no better than a plain rule (S8), and
// that the new part is finding the release copy.
describe('rule 83: Innovation says what is not new', () => {
  it('names both shares from the S8 file and the release copy as the difference', ({ skip }) => {
    skip(!existsSync(resolve(__dirname, '../../../docs/reports/out-for-delivery/studies/S8-baseline-summary.json')), 'needs docs/reports/out-for-delivery/studies/S8-baseline-summary.json, a working file that is not in the public copy');
    const d = readFileSync(resolve(__dirname, '../../../docs/submission/out-for-delivery/devpost.md'), 'utf8');
    const inn = d.slice(d.indexOf('## Innovation/Idea'), d.indexOf('\n## ', d.indexOf('## Innovation/Idea') + 5));
    const s8 = JSON.parse(readFileSync(resolve(__dirname, '../../../docs/reports/out-for-delivery/studies/S8-baseline-summary.json'), 'utf8')).workAround;
    expect(inn).toContain(`right ${s8.app.share} times in 100`);
    expect(inn).toContain(`${s8['plain rule: open over 30 days'].share}`);
    expect(inn).toMatch(/no better than the plain rule "open over 30 days"/);
    expect(inn).toMatch(/The new part is finding the release copy/);
  });
});
