// Every test count and word count in the judge files is a real count. Test counts are read from the test runner's own
// output, which tools/test-run.mjs saves in docs/reports/between-queues/receipts/test-counts.json (a grep of it( lines
// is wrong: the engine uses it.each). Run test-run.mjs after adding tests, then this test. Where that working file is
// not there (the public copy), the checks that need it skip and say so.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { DOCS } from './judge-docs';

const ROOT = path.resolve(__dirname, '../../..');
const COUNTS = 'docs/reports/between-queues/receipts/test-counts.json';
const hasCounts = fs.existsSync(path.join(ROOT, COUNTS));
const notPublic = (f: string) => `needs ${f}, a working file that is not in the public copy`;
const counts: { total: number; files: Record<string, number>; blocks: Record<string, number> } =
  hasCounts ? JSON.parse(fs.readFileSync(path.join(ROOT, COUNTS), 'utf8')) : { total: 0, files: {}, blocks: {} };

/** A document with each paragraph on one line (table rows stay as they are), so a count beside a wrapped name is seen. */
const flat = (md: string) => md.replace(/`/g, '').replace(/([^\n|])\n(?![\n|#]|\s*[-*] |\s*\d+\. )/g, '$1 ');
const words = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8').split(/\s+/).filter(Boolean).length;
const num = (s: string) => Number(s.replace(/,/g, ''));
/** The runner's count for a quoted test title; "..." stands for the rest of the title. */
function block(q: string): number | undefined {
  const parts = q.split(/\s*(?:\.\.\.|…)\s*/).filter(Boolean);
  const hit = Object.keys(counts.blocks).filter((t) => { let at = 0; for (const p of parts) { const i = t.indexOf(p, at); if (i < 0) return false; at = i + p.length; } return true; });
  return hit.length === 1 ? counts.blocks[hit[0]] : undefined;
}

type Claim = { doc: string; text: string; said: number; real: number | undefined };
const claims: Claim[] = [];
for (const doc of DOCS) {
  const t = flat(fs.readFileSync(path.join(ROOT, doc), 'utf8'));
  // "a test title" (N), (N tests) or (N cases)
  for (const m of t.matchAll(/"([^"]{12,200})"\s*\((\d+)(?:\)| tests?[,)]| cases?[,)])/g)) claims.push({ doc, text: m[0], said: num(m[2]), real: block(m[1]) });
  // a test file and its count: path/x.test.ts (N) or (N tests)
  for (const m of t.matchAll(/([\w./-]+\.test\.tsx?)\s*\((\d+)(?: tests?| cases?)?\)/g)) {
    const f = Object.keys(counts.files).find((k) => k.endsWith(m[1].replace(/^\.?\//, '')));
    claims.push({ doc, text: m[0], said: num(m[2]), real: f ? counts.files[f] : undefined });
  }
  // a bare total: "N tests" not inside brackets (the whole run)
  for (const m of t.matchAll(/(?<![(\w,])(\d[\d,]*) tests\b/g)) claims.push({ doc, text: m[0], said: num(m[1]), real: counts.total });
  // a word count: "N words" with a .md file named earlier on the same line
  for (const m of t.matchAll(/([\w-]+\.md)\b[^\n]{0,80}?(\d[\d,]*) words/g)) {
    const f = DOCS.find((d) => d.endsWith('/' + m[1]));
    claims.push({ doc, text: m[0], said: num(m[2]), real: f ? words(f) : undefined });
  }
}

describe('round 39: every test count and word count in the judge files is a real count', () => {
  it('finds the counts', () => { expect(claims.length).toBeGreaterThanOrEqual(4); });
  it('each matches the test runner or the file', ({ skip }) => {
    skip(!hasCounts, notPublic(COUNTS));
    const bad = claims.filter((c) => c.real !== c.said).map((c) => `${c.doc}: ${c.text} (real: ${c.real ?? 'not found'})`);
    console.log(`Number check: ${claims.length} counts, ${bad.length} wrong${bad.length ? '\n' + bad.join('\n') : ''}`);
    expect(bad).toEqual([]);
  });
  it('catches a wrong count', ({ skip }) => {
    skip(!hasCounts, notPublic(COUNTS));
    expect(block('the sample pair: one component and every other, on a real week of Apache Hadoop tickets')).toBe(4);
    expect(block('the first screen: one component and every other')).toBeUndefined();
  });
});

// A scope table in a document (a table whose first column holds only scopes) lists exactly the scopes in manifest.yml.
describe('round 39: every scope table matches manifest.yml', () => {
  const manifest = fs.readFileSync(path.join(ROOT, 'apps/between-queues/manifest.yml'), 'utf8');
  const want = [...manifest.slice(manifest.indexOf('  scopes:')).split(/\n(?=\S)/)[0].matchAll(/^\s+- ([a-z:.-]+)\s*$/gm)].map((m) => m[1]).sort();
  const files = [...DOCS, 'docs/reports/between-queues/PRODUCTION.md'].filter((f) => fs.existsSync(path.join(ROOT, f)));
  const tables: { file: string; scopes: string[] }[] = [];
  for (const f of files) {
    let cur: string[] | null = null;
    for (const line of [...fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n'), '']) {
      const cell = line.startsWith('|') ? line.split('|')[1].trim() : '';
      const found = [...cell.matchAll(/`([a-z]+:[a-z:.-]+)`/g)].map((m) => m[1]);
      if (found.length && cell.replace(/`[^`]+`|[,\s]|and/g, '') === '') (cur ??= []).push(...found);
      else if (!line.startsWith('|')) { if (cur) tables.push({ file: f, scopes: [...new Set(cur)].sort() }); cur = null; }
    }
  }
  it('reads the 7 scopes from the manifest and finds the scope tables', () => {
    expect(want.length).toBe(7);
    expect(tables.map((t) => t.file)).toEqual(expect.arrayContaining(['docs/submission/between-queues/listing.md', 'docs/reports/between-queues/PRODUCTION.md'].filter((f) => files.includes(f))));
  });
  it('each table lists exactly those scopes', () => {
    const bad = tables.filter((t) => t.scopes.join() !== want.join()).map((t) => `${t.file}: ${t.scopes.join(', ')}`);
    console.log(`Scope check: ${tables.length} tables, ${bad.length} wrong${bad.length ? '\n' + bad.join('\n') : ''}`);
    expect(bad).toEqual([]);
  });
});
