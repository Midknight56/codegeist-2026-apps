// The texts a reader of the entry sees say what the code does.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const app = join(__dirname, '..');
const sub = (f: string) => readFileSync(join(app, '..', '..', 'docs', 'submission', 'cold-verdict', f), 'utf8').replace(/\r/g, '');
const server = readFileSync(join(app, 'server', 'index.ts'), 'utf8').replace(/\r/g, '').split('\n');
const manifest = readFileSync(join(app, 'manifest.yml'), 'utf8').replace(/\r/g, '');
const scopes = [...manifest.split('\n  scopes:\n')[1].split('\napp:')[0].matchAll(/- (\S+)/g)].map((m) => m[1]);
const marketplace = sub('marketplace.md');

describe('the judge texts say what the code does (cross read items 3 to 5)', () => {
  it('3. the privacy proof line points at the line that saves who decided a hold', () => {
    const n = Number(/server\/index\.ts:(\d+) saves the name and account id of the person who decided a hold/.exec(sub('privacy.md'))?.[1]);
    expect(server[n - 1]).toMatch(/writeList\('cv:holds'.*decidedById: accountOf\(req\)/);
    const start = server.findIndex((l) => l.startsWith("resolver.define('decideHold'"));
    const end = server.findIndex((l, i) => i > start && l.startsWith('resolver.define('));
    expect(n - 1).toBeGreaterThan(start);
    expect(n - 1).toBeLessThan(end);
  });

  it('4. the stored file size is the one the code keeps, in the words of privacy.md', () => {
    expect(marketplace).not.toContain('400,000');
    expect(marketplace).toMatch(/long ones are squeezed; one too large even then is not kept/i);
  });

  it('5. the marketplace permission table names every scope the manifest asks for', () => {
    const table = marketplace.split('**Permissions and why**')[1].split('\n## ')[0];
    for (const s of scopes) expect(table, s).toContain('`' + s + '`');
  });

  it('U6. the marketplace stored table names the usage count that privacy.md names', () => {
    expect(sub('privacy.md')).toContain('a usage count');
    expect(marketplace.split('**What is stored, and where**')[1].split('**')[0]).toMatch(/usage count/);
  });
});

describe('a browser walk needs only files that are in git (found 10 Dec 2026)', () => {
  it('the logger PDF of work-item-file-and-hold-decision.e2e.mjs is in the repository, not ignored', async () => {
    const { execFileSync } = await import('node:child_process');
    const pdf = 'docs/evidence/cold-verdict/live-files/truck_report.pdf';
    const root = join(app, '..', '..');
    let ignored = true;
    try { execFileSync('git', ['check-ignore', '-q', pdf], { cwd: root }); } catch { ignored = false; }
    expect(ignored, `${pdf} is ignored by .gitignore`).toBe(false);
    expect(readFileSync(join(root, pdf)).subarray(0, 8).toString()).toBe('%PDF-1.4');
  });
});
