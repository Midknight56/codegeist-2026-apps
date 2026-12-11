// Round 41, gallery 17: Jira's own NOT search beside the app on the Facilities desk (development site, 10 Dec 2026).
// The numbers and keys the caption, the write-up and PROOF give must be the ones in the record of that read.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

const ROOT = path.resolve(__dirname, '../../..');
const S = 'docs/submission/between-queues';
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const rec = JSON.parse(read(`${S}/raw/desk-not-search-dev-2026-12-10.json`));
const v7 = JSON.parse(read(`${S}/records/v7-desk-coverage.json`));

describe('round 41: gallery 17, Jira\'s NOT search beside the app on the Facilities desk', () => {
  it('the record adds up: Jira\'s keys are its count, all inside the app\'s 16, and the 2 it leaves out are named', () => {
    expect(rec.jira.keys).toHaveLength(rec.jira.count);
    expect(rec.jira.footer).toBe(`${rec.jira.count} of ${rec.jira.count}`);
    expect(rec.app.keys).toHaveLength(rec.app.inNoTeamQueue);
    expect(rec.jira.keys.every((k: string) => rec.app.keys.includes(k))).toBe(true);
    expect(rec.jiraLeavesOut).toEqual(rec.app.keys.filter((k: string) => !rec.jira.keys.includes(k)).sort());
    expect(rec.app.headline).toBe(`${rec.allOpen} open requests. ${rec.app.inNoTeamQueue} reach no team queue.`);
  });
  it('the app\'s 16 are the same requests the 9 December record named', () => {
    expect([...rec.app.keys].sort()).toEqual([...v7.inNoTeamQueue].sort());
  });
  it('the caption, the write-up\'s picture text and PROOF give the record\'s numbers and the 2 keys Jira leaves out', () => {
    const cap = read(`${S}/gallery/CAPTIONS.md`).split('\n').find((l) => l.startsWith('| 17-live-desk-jira-not-search-vs-app.png |'))!;
    const alt = read(`${S}/devpost.md`).split('\n').find((l) => l.includes('(gallery/17-live-desk-jira-not-search-vs-app.png)'))!;
    const proof = read(`${S}/PROOF.md`).split('\n').find((l) => l.includes('raw/desk-not-search-dev-2026-12-10.json'))!;
    for (const [name, line] of [['CAPTIONS', cap], ['devpost', alt], ['PROOF', proof]] as const) {
      expect(line, name).toBeTruthy();
      expect(line, name).toContain(`gives ${rec.jira.count}`);
      expect(line, name).toMatch(new RegExp(`all ${rec.app.inNoTeamQueue}\\b`));
      for (const k of rec.jiraLeavesOut) expect(line, name).toContain(k);
    }
    expect(cap).toContain(rec.app.headline);
    expect(cap).toContain(rec.app.repairLine);
  });
});
