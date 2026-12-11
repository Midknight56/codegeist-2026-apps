// The Marketplace terms of use, 6.3, rule out scraping and bulk collection from the Atlassian Marketplace, and its
// robots.txt disallows /rest/. So no record of ours comes from a Marketplace /rest/ call, and no tool makes one.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(__dirname, '../../..');
const S = 'docs/submission/between-queues';
const mine = () => execFileSync('git', ['ls-files', S, 'apps/between-queues', 'packages/engines/between-queues'], { cwd: ROOT, encoding: 'utf8' })
  .split('\n').filter((f) => f && !f.endsWith('/marketplace-terms.test.ts') && /\.(md|ts|tsx|json|mjs|py|txt|yml)$/.test(f));

describe('Marketplace terms 6.3: no bulk reads of the Marketplace', () => {
  it('the bulk search records and the /rest/ listing reads are gone', () => {
    for (const f of ['marketplace-search-2026-12-09.json', 'marketplace-search-wide-2026-12-09.json', 'queue-coverage-listing-2026-12-09.json', 'queue-coverage-version-2026-12-10.json'])
      expect(fs.existsSync(path.join(ROOT, S, 'raw', f)), f).toBe(false);
  });
  it('no file of this app names a Marketplace /rest/ address or a bulk search record', () => {
    const hits = mine().filter((f) => /marketplace\.atlassian\.com\/rest\/|marketplace-search(-wide)?-2026|queue-coverage-(listing|version)-/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
    expect(hits).toEqual([]);
  });
  it('the Queue Coverage facts cite one read of its public listing page', () => {
    const rec = JSON.parse(fs.readFileSync(path.join(ROOT, S, 'records/queue-coverage-page-2026-12-10.json'), 'utf8'));
    expect(rec.page).toMatch(/^https:\/\/marketplace\.atlassian\.com\/apps\/\d+\//);
    expect(rec.status).toBe(200);
    expect(fs.readFileSync(path.join(ROOT, S, 'PROOF.md'), 'utf8')).toContain('records/queue-coverage-page-2026-12-10.json');
  });
});

describe('the nearest apps come from the hand search of 10 Dec 2026, first page only', () => {
  const rd = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  for (const f of [`${S}/PROOF.md`, `${S}/devpost.md`]) {
    it(`${f} cites the hand search record and names the two saved filter apps it found`, () => {
      const s = rd(f);
      expect(s).toContain('records/marketplace-hand-search-2026-12-10.md');
      expect(s).toContain('Filter History for Jira');
      expect(s).toContain('Filter Hygiene');
      expect(s).toMatch(/first page|page 1 of the results/);
      // our words are never called the listing's summary, and the old 9 Dec reads are not cited
      expect(s).not.toMatch(/listing's own summary|own summary on its Marketplace listing|Marketplace[^\n]*read on 9 December 2026/);
    });
  }
  it('every card quote in the PROOF table is in the record', () => {
    const rec = rd(`${S}/records/marketplace-hand-search-2026-12-10.md`);
    const rows = rd(`${S}/PROOF.md`).split('\n').filter((l) => /^\| .*\(Marketplace(, [\d.k]+ installs?)?\)/.test(l));
    expect(rows.length).toBe(8);
    for (const r of rows) for (const m of r.matchAll(/card: "([^"]+)"/g)) expect(rec, m[1]).toContain(m[1]);
  });
});
