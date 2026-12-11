// Round 48 (round 47: A 17, B 18). Text only. Each test failed on main 14a62d29 first.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

const ROOT = path.resolve(__dirname, '../../..');
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const S = 'docs/submission/between-queues';
const dev = read(`${S}/devpost.md`);
const audit = read('docs/reports/between-queues/PICTURE-AUDIT.md').split('\n');

describe('round 48 item 1: every picture says whether it is live or from the stand-in page (judge B)', () => {
  const pics = [...dev.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)].map((m) => ({ alt: m[1], src: m[2] }));
  it('the write-up has its pictures', () => expect(pics.length).toBeGreaterThanOrEqual(9));
  for (const { alt, src } of pics) {
    it(`${src} starts with Live or Stand-in page, and that matches the picture audit`, () => {
      expect(alt).toMatch(/^(Live\b|Stand-in page:)/);
      const row = audit.find((l) => l.startsWith(`| ${src.replace(/^\.\//, '')} `))!;
      expect(row, src).toBeTruthy();
      const kind = row.split('|')[3].trim();
      expect(kind, src).toBe(alt.startsWith('Live') ? 'live' : 'stand-in');
    });
  }
});

describe('round 48 item 2: the Marketplace searches, one fact per sentence (judge A)', () => {
  for (const f of [`${S}/devpost.md`, `${S}/PROOF.md`]) {
    it(`${f}: no sentence names both page 1 and pages 1 to 3`, () => {
      for (const sent of read(f).split(/(?<=\.) /)) {
        if (/Marketplace|marketplace-hand-search/.test(sent)) expect(/first page|page 1\b/.test(sent) && /pages 1 to 3/.test(sent), sent.slice(0, 90)).toBe(false);
      }
    });
  }
});

describe('round 48 item 3: impact leads with the real team, and Hadoop gives 975 beside 977 (judge A)', () => {
  const p = dev.split('\n').find((l) => l.startsWith('**Potential Impact.**'))!;
  it('the first sentence is XWiki filter 16837', () => expect(p.split('. ')[0]).toMatch(/XWiki's release filter 16837/));
  it('977 and 975 are in the same sentence', () => {
    const s = p.split(/(?<=\.) /).find((x) => x.includes('977'))!;
    expect(s).toMatch(/component is EMPTY[^.]*975/);
  });
});

describe('round 48 item 4: no compute units in the write-up (judge A)', () => {
  it('GB seconds is in PROOF only', () => {
    expect(dev).not.toMatch(/GB seconds/);
    expect(read(`${S}/PROOF.md`)).toMatch(/500 GB seconds a month per site/);
  });
  it('JQL is explained the first time it appears', () => expect(dev.slice(dev.indexOf('JQL'))).toMatch(/^JQL \(Jira's search language\)/));
});

describe('round 48 item 5: step 4 does one of three things (both judges)', () => {
  const line = 'Step 4 does one of three things. On the stored example, it changes only the example. On your own saved filter, it writes after a confirm box, with Undo';
  it('the write-up step list and the judge guide say it', () => {
    expect(dev).toContain(line);
    expect(read('apps/between-queues/JUDGES.md')).toContain(line);
  });
});

describe('round 48: the third hand search and its nearest rival, named honestly (the lead\'s record)', () => {
  const RECP = 'records/marketplace-hand-search-prediction-words-2026-12-10.md';
  const rec = read(`${S}/${RECP}`).replace(/\s+/g, ' ');
  const proof = read(`${S}/PROOF.md`);
  it('its numbers in the write-up and PROOF are the record\'s', () => {
    for (const n of ['16 search words', '48 pages', '864 cards']) expect(rec, n).toContain(n);
    for (const t of [dev, proof]) { expect(t).toContain(RECP); expect(t).toMatch(/16 search words \(864 cards\) and 4 full listings/); }
    for (const n of ['24 pages, 432 cards, 306', '4:05 PM to 4:25 PM']) expect(rec, n).toContain(n);
  });
  it('JQL Contract Tests for Jira is a row in the write-up table and in PROOF, with the listing quoted exactly as the record has it', () => {
    const q = '"No scheduled monitoring, alerts, Jira writes, AI"';
    expect(rec).toContain(q);
    // the write-up keeps one outside quote only (the Rovo line), so its table row says the same words without quote marks
    expect(dev.split('\n').find((l) => l.startsWith('| JQL Contract Tests for Jira |'))).toContain('its listing says it has no scheduled monitoring, alerts, Jira writes or AI');
    expect(proof.split('\n').find((l) => l.startsWith('| JQL Contract Tests for Jira,'))).toContain(q);
  });
  it('PROOF lists Queue Router for JSM and RoutingDrift, both read in full', () => {
    for (const a of ['Queue Router for JSM, RiverHub', 'RoutingDrift, TechnofyStore']) expect(proof).toMatch(new RegExp(`\\| ${a} \\(Marketplace, listing read in the third search\\)`));
    expect(rec).toMatch(/Full listings read \(Overview tab, Cloud\): JQL Contract Tests for Jira, Queue Router for JSM, RoutingDrift/);
  });
});
