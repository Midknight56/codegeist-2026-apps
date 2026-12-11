// No file or picture a judge sees names the owner. The two name words are kept as short hashes, so this file does not
// name him either. A contact address (a word followed by "@") is allowed: the privacy policy and listing need one.
// Copied from the Out for Delivery check. The pictures are read by tools/picture-name-check.py (Windows' own text reader,
// four passes, one inverted); it must fail on the still from git (7e48fe96) that showed the name, and pass on every
// picture under docs/submission/between-queues now.
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { tmpdir } from 'node:os';

const ROOT = resolve(__dirname, '../../..');
const DIRS = ['docs/submission/between-queues', 'docs/reports/between-queues', 'apps/between-queues/server', 'apps/between-queues/static/page/src', 'apps/between-queues/JUDGES.md']
  .filter((p) => existsSync(join(ROOT, p))); // a working folder is not in the public copy
// a stranger's public GitHub repo quoted in the rules data shares the first name word; it is not the owner
const OTHERS = new Set(['docs/reports/between-queues/real/rules-in-the-wild.json']);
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
  for (const m of text.matchAll(/[A-Za-z]+(@)?/g)) if (!m[1] && BANNED.has(hash(m[0]))) hits.push(m[0]);
  return hits;
}

describe('no judge file names the owner', () => {
  it('finds a name and lets a contact address through', () => {
    expect(namedIn(['A', 'd', 'r', 'i', 'a', 'n'].join('') + ' was here')).toHaveLength(1);
    expect(namedIn('edited by ' + ['F', 'e', 'r', 'g', 'u', 's', 'o', 'n'].join(''))).toHaveLength(1);
    expect(namedIn('mail ' + ['a', 'd', 'r', 'i', 'a', 'n'].join('') + '@example.com')).toHaveLength(0);
  });
  it('no text file a judge reads holds the name', () => {
    const bad = DIRS.flatMap(files).map((f) => f.slice(ROOT.length + 1).replace(/\\/g, '/'))
      .filter((f) => !OTHERS.has(f) && namedIn(readFileSync(join(ROOT, f), 'utf8')).length);
    expect(bad).toEqual([]);
  });
});

const PY = process.env.PYTHON ?? 'python';
const inHistory = (sha: string) => {
  try { execFileSync('git', ['cat-file', '-e', `${sha}^{commit}`], { cwd: ROOT, stdio: 'ignore' }); return true; } catch { return false; }
};
const notInHistory = (sha: string) => `needs commit ${sha}, which a copy with a fresh history does not hold`;
const check = (args: string[]) => new Promise<{ status: number | null; stdout: string; stderr: string }>((done) => {
  const c = spawn(PY, [join(ROOT, 'apps/between-queues/tools/picture-name-check.py'), ...args], { cwd: ROOT });
  let stdout = '', stderr = '';
  c.stdout.on('data', (b) => { stdout += b; });
  c.stderr.on('data', (b) => { stderr += b; });
  c.on('close', (status) => done({ status, stdout, stderr }));
});
describe.skipIf(process.platform !== 'win32')('no picture a judge sees names the owner', () => {
  it('reads every path it is given: 4 pictures in, 4 answers out', async () => {
    // with powershell -File, only the first of many paths reached the reader, so 3 of the 4 views of a picture went unread
    const dir = mkdtempSync(join(tmpdir(), 'bq-paths-'));
    const src = readFileSync(join(ROOT, 'docs/submission/between-queues/gallery/12b-service-desk-passed.png'));
    const files = ['a', 'b', 'c', 'd'].map((n) => { const f = join(dir, `${n}.png`); writeFileSync(f, src); return f; });
    const r = await check(['--lines', ...files]);
    expect(r.stdout.split(/\r?\n/).filter(Boolean).sort(), r.stderr).toEqual(['a.png', 'b.png', 'c.png', 'd.png']);
  }, 120_000);
  it('the check finds the name in the live still from git (7e48fe96)', async ({ skip }) => {
    skip(!inHistory('7e48fe96'), notInHistory('7e48fe96'));
    const dir = mkdtempSync(join(tmpdir(), 'bq-name-'));
    const old = join(dir, 'still-30-old.png');
    writeFileSync(old, execFileSync('git', ['show', '7e48fe96:docs/submission/between-queues/stills/30-live-guard-new-ticket.png'], { cwd: ROOT, maxBuffer: 50_000_000 }));
    const r = await check([old]);
    expect(r.status, r.stdout + r.stderr).toBe(1);
  }, 120_000);
  it('no picture anywhere under docs/submission/between-queues holds the name', async () => {
    // the whole folder, not a list of folders: a copy in raw/ was missed when the list named only four
    const r = await check(['docs/submission/between-queues']);
    expect(r.stdout.split('\n').filter((l) => l.startsWith('NAMED'))).toEqual([]);
    expect(r.status).toBe(0);
  }, 900_000);
});
