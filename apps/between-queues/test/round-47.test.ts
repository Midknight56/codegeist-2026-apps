// Round 47 (round 46: A 18, B 19). Hold 18+: text only. Each test failed on main a7cee46f first.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

const ROOT = path.resolve(__dirname, '../../..');
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const S = 'docs/submission/between-queues';
const dev = read(`${S}/devpost.md`);

describe('round 47 item 1: each picture in the sample table matches its own caption (judge B)', () => {
  // the table's source: tools/test-run.mjs writes TEST-RUN.md only when every test passes
  const run = read('apps/between-queues/tools/test-run.mjs');
  const table = run.slice(run.indexOf('| Sample | Live records | Pictures |'));
  const row = (start: string) => table.split('\n').find((l) => l.startsWith(start))!.split('|').map((x) => x.trim())[3];
  const audit = read('docs/reports/between-queues/PICTURE-AUDIT.md').split('\n');
  const caps = read(`${S}/gallery/CAPTIONS.md`).split('\n');
  const named = (cell: string) => {
    const [st, ga = ''] = cell.split(/gallery/i);
    const nums = (t: string) => (t.match(/\b\d{2}\b/g) ?? []);
    return [...nums(st).map((n) => `stills/${n}-`), ...nums(ga).map((n) => `gallery/${n}-`)];
  };
  it('every still and gallery picture on the BQL row says BQL in its audit row or caption, and none says the BQ component filter', () => {
    const pics = named(row('| Labels, project BQL'));
    expect(pics).toEqual(expect.arrayContaining(['stills/30-', 'gallery/02-']));
    for (const p of pics) {
      const a = audit.find((l) => l.startsWith(`| ${p}`));
      expect(a, p).toBeTruthy();
      const c = p.startsWith('gallery/') ? caps.find((l) => l.startsWith(`| ${p.slice(8)}`)) ?? '' : '';
      expect(`${a} ${c}`, p).toMatch(/BQL/);
      expect(`${a} ${c}`, p).not.toMatch(/BQ every other component|component != common/);
    }
  });
  it('the BQ row names no still or gallery picture, only the 9 film frames, and says they show the BQ component filter', () => {
    const cell = row('| Component, project BQ');
    expect(named(cell)).toEqual([]);
    expect(cell).toMatch(/9 film frames/);
    expect(cell).toMatch(/BQ every other component/);
  });
});

describe('round 47 item 2: PROOF says which Marketplace search each row came from (judge A)', () => {
  const proof = read(`${S}/PROOF.md`);
  it('every "first page only" line also names the 3 page record, or says which rows were first page only', () => {
    for (const l of proof.split('\n').filter((x) => /first page only/.test(x))) {
      expect(l, l.slice(0, 80)).toMatch(/marketplace-hand-search-3-pages-2026-12-10\.md|first search/);
    }
    expect(proof).toMatch(/Three rows come from the first page only: JQL Stabilizer for Jira, Enhanced Search for Jira and JQL Search Extensions for Jira\./);
  });
  it('the apps PROOF says the 3 page search found again are in that record', () => {
    const rec = read(`${S}/records/marketplace-hand-search-3-pages-2026-12-10.md`);
    for (const a of ['Queue Coverage for JSM', 'DriftGuard', 'Smart Filter Manager for Jira', 'Filter History for Jira', 'Filter Hygiene']) expect(rec, a).toContain(a);
    for (const a of ['JQL Stabilizer', 'Enhanced Search', 'JQL Search Extensions']) expect(rec, a).not.toContain(a);
  });
});

describe('round 47 item 3: three plain sentences first, the words after (both judges)', () => {
  const lines = dev.split('\n');
  const at = lines.findIndex((l) => l.startsWith('For the triage lead'));
  it('the opening is 3 sentences that define no term: who, what goes wrong, what the app does', () => {
    const o = lines[at];
    expect(o.split(/(?<=\.) /)).toHaveLength(3);
    expect(o).not.toMatch(/a list a team works from|search behind it/);
    expect(o).toMatch(/empty field/);
    expect(o).toMatch(/75 days/);
    expect(o).toMatch(/where tickets not made yet will land/);
    expect(o).toMatch(/tests the fix on the same tickets/);
  });
  it('the next paragraph says what a queue and its rule are, in the app\'s own header words', () => {
    expect(lines[at + 2]).toBe('A queue is a list a team works from, such as a saved filter. Its rule is the search behind it.');
    expect(read('apps/between-queues/static/page/src/App.tsx')).toContain('A queue is a list a team works from, such as a saved filter. Its rule is the search behind it.');
  });
});

describe('round 47 item 4: the Saved checks count in the guide matches still 26 (judge B)', () => {
  it('the guide says a fresh site shows 1 and our development site shows 3', () => {
    const j = read('apps/between-queues/JUDGES.md');
    expect(j).toMatch(/shows 1 check, failing, on a fresh site\. Our development site holds older checks, so its tab reads Saved checks \(3, failing\) \(\[still 26/);
    expect(j).toContain('stills/26-no-permission.png');
  });
});

describe('round 47 item 5: what steps 3 and 4 do on the stored example (judge A)', () => {
  for (const f of [`${S}/devpost.md`, 'apps/between-queues/JUDGES.md']) {
    it(`${f} says the check is kept in the app, Jira does not change, and how to check your own`, () => {
      const t = read(f);
      expect(t).toMatch(/On the stored XWiki example, the check is kept in the app only\./);
      expect(t).toMatch(/On the stored XWiki example, it changes the example's rule, not your Jira: the screen says "Nothing in Jira changed\."/);
      expect(t).toMatch(/press "Run on my site" in the More row/);
    });
  }
});
