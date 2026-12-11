// Rule 62: the top of TEST-RUN.md names every record a judge can open in records/: the file, what it proves, the day,
// and whether it was read live on a real site or is a saved real read replayed. Live records come first.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const sub = resolve(__dirname, '../../../docs/submission/out-for-delivery');
const run = readFileSync(resolve(sub, 'TEST-RUN.md'), 'utf8');
const top = run.slice(0, run.indexOf('## Tests, run fresh'));
const rows = top.split('\n').filter((l) => l.startsWith('| `records/'));
const cells = (l: string) => l.split('|').slice(1, -1).map((c) => c.trim());

describe('rule 62: TEST-RUN.md names every record at the top', () => {
  it('a "Live records" table comes before the test counts', () => {
    expect(top).toMatch(/## Live records/);
  });
  it('every file in records/ has one row: file, what it proves, day, live or saved', () => {
    const files = readdirSync(resolve(sub, 'records')).sort();
    expect(rows.map((r) => cells(r)[0].replace(/`/g, '').replace('records/', '')).sort()).toEqual(files);
    for (const r of rows) {
      const c = cells(r);
      expect(c.length, r).toBe(4);
      expect(c[1].length, r).toBeGreaterThan(20);
      expect(c[2], r).toMatch(/^\d{1,2} Dec 2026/);
      expect(c[3], r).toMatch(/^(Live on the production install|Live on the development site|Live from public sites|Saved real reads, replayed|Study rows)$/);
    }
  });
  it('the live records come first, and MP-12 and the rate limit are among them', () => {
    const kinds = rows.map((r) => cells(r)[3].startsWith('Live') ? 0 : 1);
    expect(kinds).toEqual([...kinds].sort());
    for (const f of ['gitlab-advice-mp-12.txt', 'github-rate-limit.txt', 'live-wake-mob-22.txt']) {
      expect(cells(rows.find((r) => r.includes(f))!)[3]).toMatch(/^Live/);
    }
  });
});

// Rule 92: the production checks of the copied aiohttp fix are on file: the Rovo reply (still 26) and the wake on a real
// work item, MYS-16 (still 27), each with its record, its SOURCES row and its Evidence row.
describe('rule 92: the copied aiohttp fix on production is on file', () => {
  it('records, SOURCES and the Evidence table name stills 26 and 27 and say "copied into v3.14.4"', async () => {
    const { readFileSync, existsSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const sub = (f: string) => readFileSync(resolve(__dirname, '../../../docs/submission/out-for-delivery', f), 'utf8');
    expect(existsSync(resolve(__dirname, '../../../docs/submission/out-for-delivery/stills/27-the-copied-fix-on-a-real-work-item-production.png'))).toBe(true);
    expect(sub('records/copied-fix-wake-mys-16-production.txt')).toContain('The fix was merged on another branch and copied into v3.14.4.');
    expect(sub('records/rovo-live-production-2026-12-09.txt')).toMatch(/aiohttp[\s\S]*The fix was merged on another branch and copied into v3\.14\.4\./);
    const src = sub('SOURCES.md');
    expect(src).toMatch(/`stills\/27-the-copied-fix-on-a-real-work-item-production\.png`[^\n]*copied into v3\.14\.4/);
    expect(src).toMatch(/`stills\/26-rovo-on-the-aiohttp-copy-production\.png`[^\n]*copied into v3\.14\.4/);
    const ev = sub('devpost.md').split('## Evidence')[1] ?? '';
    expect(ev).toContain('records/copied-fix-wake-mys-16-production.txt');
    expect(ev).toContain('still 27');
  });
});
