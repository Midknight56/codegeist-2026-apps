// Round 43, from round 42 (A 17, B 16). Both judges marked innovation (c) missing after the write-up called finding
// tickets in no queue "a known first step"; in round 27 it led with reading the queues' rules and both marked (c) met.
// Gallery 18 numbered 4 panels against 3 steps. The 14 versus 16 on the desk was left as "not read". Each test failed
// on main 18015088 first.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

const ROOT = path.resolve(__dirname, '../../..');
const S = 'docs/submission/between-queues';
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r/g, '');
const dev = read(`${S}/devpost.md`);
const caps = read(`${S}/gallery/CAPTIONS.md`);
const proof = read(`${S}/PROOF.md`);
const audit = read('docs/reports/between-queues/PICTURE-AUDIT.md');
const shots = read('apps/between-queues/tools/gallery-shots.mjs');
const parts = read('apps/between-queues/static/page/src/parts.tsx');
const line = (start: string) => dev.split('\n').find((l) => l.startsWith(start)) ?? '';

describe('round 43 item 1: innovation leads with reading the rules', () => {
  const inn = line('**Innovation/Idea.**');
  it('opens with the rules, not the tickets, and drops "a known first step"', () => {
    expect(inn).toMatch(/^\*\*Innovation\/Idea\.\*\* Queue coverage testing: test the queues' rules, not the tickets\./);
    expect(dev).not.toMatch(/known first step/);
  });
  it('names the three things only rule reading gives, before the ticket tools', () => {
    const tools = inn.indexOf('Queue Coverage for JSM');
    for (const w of ['tickets not made yet', 'on any field', 'tests a repair on the same tickets']) {
      expect(inn.indexOf(w), w).toBeGreaterThan(0);
      expect(inn.indexOf(w), w).toBeLessThan(tools);
    }
  });
  it('quotes Queue Coverage only from its own listing, and the Hadoop number from its record', () => {
    const rec = JSON.parse(read(`${S}/records/queue-coverage-page-2026-12-10.json`));
    const q = inn.match(/its listing says it compares (up to 200 visible requests using your current Jira permissions)/)![1];
    expect(rec.facts['what it does, from its key highlights']).toContain(`Compare ${q}`);
    const apache = JSON.parse(read(`${S}/raw/apache-open-owner-and-version-empty.json`));
    const hadoop = apache.rows.find((r: { project: string }) => r.project === 'HADOOP');
    expect(inn).toContain(`${hadoop.assigneeEmptyWithComponent.toLocaleString('en-US')} open tickets have a component but no owner`);
  });
  it('the table opens with "Reads the queues\' rules, not the tickets": only Between Queues says yes', () => {
    const rows = dev.split('\n').filter((l) => l.startsWith('| '));
    const head = rows.find((l) => l.includes("Reads the queues' rules, not the tickets"))!;
    expect(head.split('|')[2].trim()).toBe("Reads the queues' rules, not the tickets");
    const cell = (who: string) => rows.find((l) => l.startsWith(`| ${who}`))!.split('|')[2].trim();
    expect(cell('Between Queues')).toBe('Yes');
    for (const who of ['Queue Coverage for JSM', "Jira's own `NOT` search", 'A search for the empty field']) expect(cell(who), who).toMatch(/^No\b/);
  });
});

describe('round 43 item 2: gallery 16c, nothing for a search to find today', () => {
  const pic = '16c-live-nothing-to-search-yet-a-gap.png';
  it('is built from live still 37 and gallery 16, and is in the write-up', () => {
    expect(fs.existsSync(path.join(ROOT, S, 'gallery', pic))).toBe(true);
    expect(shots).toContain("'37-jira-neither-rule-zero-today-live.png'");
    expect(shots).toContain("'16-live-zero-today-prediction.png'");
    expect(dev).toContain(`(gallery/${pic})`);
  });
  it('has a caption, and live rows for it and still 37', () => {
    expect(caps).toMatch(new RegExp(`^\\| ${pic} \\| Live, development site`, 'm'));
    expect(caps).toContain('"There are no work items here yet"');
    for (const p of [`gallery/${pic}`, 'stills/37-jira-neither-rule-zero-today-live.png']) expect(audit, p).toMatch(new RegExp(`^\\| ${p} \\|[^|]+\\| live \\| yes \\|`, 'm'));
    expect(proof).toContain('(gallery 16c)');
  });
});

describe('round 43 item 3: the 2 requests Jira misses are the 2 with an empty Region', () => {
  it('no text says the empty field was not read', () => {
    for (const [f, t] of [['devpost', dev], ['CAPTIONS', caps], ['PROOF', proof], ['record', read(`${S}/raw/desk-not-search-dev-2026-12-10.json`)]]) {
      expect(t, f).not.toMatch(/did not read which field|was not read/i);
    }
  });
  it('the record holds the live reads, and the write-up, caption and PROOF say them', () => {
    const rec = JSON.parse(read(`${S}/raw/desk-not-search-dev-2026-12-10.json`));
    expect(rec.regionEmpty.keys).toEqual(['FAC-247', 'FAC-183']);
    expect(rec.regionNotEmpty.count).toBe(14);
    for (const [f, t] of [['devpost', dev], ['CAPTIONS', caps], ['PROOF', proof]]) {
      expect(t, f).toMatch(/`region is EMPTY` returns exactly FAC-247 and FAC-183/);
      expect(t, f).toMatch(/the 3 region queues hold 0 open requests/);
    }
  });
});

describe('round 43 item 4: gallery 18 is numbered as the step bar', () => {
  const bar = JSON.parse(parts.match(/const names = (\[[^\]]+\])/)![1].replace(/'/g, '"'));
  const cuts = [...shots.matchAll(/await cut\((\d+|null), '([^']+)'/g)].map((m) => ({ num: m[1] === 'null' ? null : Number(m[1]), label: m[2] }));
  // round 44: the bar has 4 steps, so the picture has 4 numbered panels, the bar's names in order
  it('the panels carry the step bar names in order, numbered 1 to the bar\'s length, none unnumbered', () => {
    expect(cuts.map((c) => c.label)).toEqual(bar);
    expect(cuts.map((c) => c.num)).toEqual(bar.map((_: string, i: number) => i + 1));
  });
  it('the caption numbers gallery 18 to the bar\'s length and no further', () => {
    const row = caps.split('\n').find((l) => l.startsWith('| 18-'))!;
    expect(row).not.toMatch(new RegExp(`\\b${bar.length + 1}, `));
    expect(row).toMatch(new RegExp(`\\b${bar.length}, ${bar.at(-1)}`));
  });
});

describe('round 43 item 5: plain opener, words after the picture, limits at first mention', () => {
  // round 47: the opener is the first paragraph; the words that say what a queue is follow it
  const opener = dev.slice(dev.indexOf('\n') + 1, dev.indexOf('![')).trim().split('\n\n')[0];
  // round 46 (both judges): the opener's first sentence now says what a queue and its rule are (round-46.test.ts)
  it('the opener is 3 sentences', () => {
    expect(opener.split(/(?<=\.) /)).toHaveLength(3);
  });
  it('the first mention of the daily run gives its reach, and the first "the moment" says it is for saved filters', () => {
    // round 44: one wording for the limit; the first mention points to it (round-44.test.ts holds the wording)
    // round 45: one timing sentence (round-45.test.ts); the Words line points to it before any timing is said
    // round 46: step 3 of how it works points to the timing line before any timing is said
    const words = dev.indexOf('When it runs is the first line under Honest limits.');
    expect(words).toBeGreaterThan(0);
    expect(words).toBeLessThan(dev.indexOf('daily run'));
    const moment = dev.indexOf('the moment one of its saved filters is edited');
    expect(dev.slice(moment, moment + 120)).toMatch(/saved filters is edited\. Anything else, such as a service desk queue edit, waits for the daily run/);
  });
  it('one line each for 975 versus 977 and 14 versus 16', () => {
    // round 44: one Hadoop figure in every file; the three reads are explained once, in PROOF
    // round 48 (judge A): Jira's own component is EMPTY count, 975, sits beside 977 in the same sentence (round-48.test.ts)
    expect(line('**Potential Impact.**')).toMatch(/the app finds 977 on neither list/);
    expect(dev).toMatch(/^Why 14 and 16: /m);
  });
});
