// No file of this app in the public copy holds a person's email address. Addresses inside public filter rules were
// replaced on 10 Dec 2026 with stable labels (person-a@example.invalid, the same person always the same label).
// Allowed: example.invalid labels and our own contact address on midknightltd.com.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(__dirname, '../../..');
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const ok = (e: string) => /@example\.invalid/.test(e) || /@midknightltd\.com$/.test(e);

function publicFiles(): string[] {
  const all = execFileSync('git', ['ls-files', 'apps/between-queues', 'packages/engines/between-queues', 'docs/submission/between-queues'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  const out = execFileSync('python', ['-I', path.join(ROOT, 'tools/public-export-check.py'), 'filter'], { cwd: ROOT, input: all.join('\n') + '\n', encoding: 'utf8' });
  return out.split('\n').map((l) => l.trim()).filter((f) => f && /\.(md|ts|tsx|json|mjs|py|txt|yml|csv)$/.test(f));
}

describe('no real email address in the public copy', () => {
  it('every address in a public file of this app is an example.invalid label or our own contact address', () => {
    const bad: string[] = [];
    for (const f of publicFiles()) for (const e of fs.readFileSync(path.join(ROOT, f), 'utf8').match(EMAIL) ?? []) if (!ok(e)) bad.push(`${f}: ${e.replace(/^[^@]{0,2}[^@]*@/, (m) => m.slice(0, 2) + '***@')}`);
    expect(bad).toEqual([]);
  });
  it('the raw folder says the addresses were replaced, and when', () => {
    expect(fs.readFileSync(path.join(ROOT, 'docs/submission/between-queues/raw/README.md'), 'utf8')).toMatch(/replaced on 10 Dec 2026/);
  });
  it('test comments say what a test checks, with no gate run names', () => {
    const hits = publicFiles().filter((f) => new RegExp(['G3', 'run'].join(' '), 'i').test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
    expect(hits).toEqual([]);
  });
});
