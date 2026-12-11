// Rule 38: no file a judge reads names the owner. The two words are kept as short hashes, so this file does not name
// him either. A contact address (a word followed by "@") is allowed: the privacy policy needs one. The pictures are read
// by scripts/picture-name-check.py (Windows' own text reader, four passes, one of them inverted for white text on a
// coloured @mention); it must fail on the old listing picture from git that showed the name, and pass on every picture now.
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const ROOT = resolve(__dirname, '../../..');
const DIRS = ['docs/submission/out-for-delivery', 'docs/reports/out-for-delivery', 'apps/out-for-delivery/server', 'apps/out-for-delivery/JUDGES.md']
  .filter((p) => existsSync(join(ROOT, p))); // a working folder is not in the public copy
const BANNED = new Set(['c23ad6f184120146', '78d3c5c059cb1b18']);
const TEXT = /\.(md|txt|json|csv|ts|tsx|html|yml)$/i;

function files(p: string): string[] {
  const full = join(ROOT, p);
  if (statSync(full).isFile()) return [full];
  return readdirSync(full).flatMap((n) => (statSync(join(full, n)).isDirectory() ? files(join(p, n)) : TEXT.test(n) ? [join(full, n)] : []));
}
const hash = (w: string) => createHash('sha256').update(w.toLowerCase()).digest('hex').slice(0, 16);

export function namedIn(text: string): string[] {
  const hits: string[] = [];
  for (const m of text.matchAll(/[A-Za-z]+(@)?/g)) if (!m[1] && BANNED.has(hash(m[0].replace(/@$/, '')))) hits.push(m[0]);
  return hits;
}

describe('rule 38: no judge file names the owner', () => {
  it('finds a name and lets a contact address through', () => {
    expect(namedIn(['A', 'd', 'r', 'i', 'a', 'n'].join('') + ' was here')).toHaveLength(1);
    expect(namedIn('mail ' + ['a', 'd', 'r', 'i', 'a', 'n'].join('') + '@example.com')).toHaveLength(0);
  });
  it('no text file a judge reads holds the name', () => {
    const bad = DIRS.flatMap(files).filter((f) => namedIn(readFileSync(f, 'utf8')).length).map((f) => f.slice(ROOT.length + 1));
    expect(bad).toEqual([]);
  });
});

const PY = process.env.PYTHON ?? 'python';
const inHistory = (sha: string) => {
  try { execFileSync('git', ['cat-file', '-e', `${sha}^{commit}`], { cwd: ROOT, stdio: 'ignore' }); return true; } catch { return false; }
};
const notInHistory = (sha: string) => `needs commit ${sha}, which a copy with a fresh history does not hold`;
// Run without blocking: a 70 second synchronous call held the test worker, and the runner's own messages timed out
// ("Timeout calling onTaskUpdate", a deploy chain run on 9 Dec 2026).
const check = (args: string[]) => new Promise<{ status: number | null; stdout: string; stderr: string }>((done) => {
  const c = spawn(PY, [join(ROOT, 'apps/out-for-delivery/scripts/picture-name-check.py'), ...args], { cwd: ROOT });
  let stdout = '', stderr = '';
  c.stdout.on('data', (b) => { stdout += b; });
  c.stderr.on('data', (b) => { stderr += b; });
  c.on('close', (status) => done({ status, stdout, stderr }));
});
describe.skipIf(process.platform !== 'win32')('rule 38: no picture a judge sees names the owner', () => {
  it('reads every path it is given: 4 pictures in, 4 answers out', async () => {
    // with powershell -File, only the first of many paths reached the reader, so 3 of the 4 views of a picture went unread
    const dir = mkdtempSync(join(tmpdir(), 'od-paths-'));
    const src = readFileSync(join(ROOT, 'docs/submission/out-for-delivery/gallery/03-track-it-on-a-work-item.png'));
    const files = ['a', 'b', 'c', 'd'].map((n) => { const f = join(dir, `${n}.png`); writeFileSync(f, src); return f; });
    const r = await check(['--lines', ...files]);
    expect(r.stdout.split(/\r?\n/).filter(Boolean).sort(), r.stderr).toEqual(['a.png', 'b.png', 'c.png', 'd.png']);
  }, 120_000);
  it('the check finds the name in the old listing picture (commit 185b78a8), white on a blue @mention', async ({ skip }) => {
    skip(!inHistory('185b78a8'), notInHistory('185b78a8'));
    const dir = mkdtempSync(join(tmpdir(), 'od-name-'));
    const old = join(dir, 'highlight-1-old.png');
    writeFileSync(old, execFileSync('git', ['show', '185b78a8:docs/submission/out-for-delivery/listing/highlight-1.png'], { cwd: ROOT, maxBuffer: 50_000_000 }));
    const r = await check([old]);
    expect(r.status, r.stdout + r.stderr).toBe(1);
  }, 120_000);
  it('no still, gallery or listing picture holds the name', async () => {
    const r = await check(['docs/submission/out-for-delivery/stills', 'docs/submission/out-for-delivery/gallery', 'docs/submission/out-for-delivery/listing']);
    expect(r.stdout.split('\n').filter((l) => l.startsWith('NAMED'))).toEqual([]);
    expect(r.status).toBe(0);
  }, 600_000);
});
