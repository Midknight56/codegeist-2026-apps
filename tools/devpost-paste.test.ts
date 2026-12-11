// A write up pasted into Devpost must hold no relative link and no relative picture: Devpost shows them dead. Gallery
// numbers in the text are the positions a judge sees, not the numbers in the file names.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const APPS = readdirSync(join(ROOT, 'docs/submission')).filter((a) => existsSync(join(ROOT, 'docs/submission', a, 'devpost.md')));
const run = (args: string[]) => execFileSync('python', [join(ROOT, 'tools/devpost-paste.py'), ...args], { encoding: 'utf8' });
const temp = () => mkdtempSync(join(tmpdir(), 'paste-'));
const REPO = 'https://github.com/example/apps';
const RAW = 'https://raw.githubusercontent.com/example/apps/main';

const noCode = (md: string) => md.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ');
/** Every link or picture target left in a text, outside code. */
function targets(md: string): string[] {
  const prose = noCode(md);
  return [
    ...[...prose.matchAll(/\]\(\s*<?([^)\s>]+)/g)].map((m) => m[1]),
    ...[...prose.matchAll(/^\[[^\]]+\]:\s*(\S+)/gm)].map((m) => m[1]),
    ...[...prose.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)/g)].map((m) => m[1]),
  ];
}
const relative = (md: string) => targets(md).filter((t) => !/^(https?:|mailto:)/.test(t));
const source = (app: string) => readFileSync(join(ROOT, 'docs/submission', app, 'devpost.md'), 'utf8').replace(/\r/g, '');

describe('the Devpost paste copies, with no public repository', () => {
  const out = temp();
  beforeAll(() => { run(['--out', out]); });
  const read = (app: string) => readFileSync(join(out, app, 'devpost-paste.md'), 'utf8');

  it('are made for all 12 apps', () => {
    expect(APPS.length).toBe(12);
    for (const a of APPS) expect(existsSync(join(out, a, 'devpost-paste.md')), a).toBe(true);
  });
  it('hold no relative link, no relative picture and no "Picture:" line', () => {
    for (const a of APPS) {
      expect(relative(read(a)), a).toEqual([]);
      expect(read(a), a).not.toContain('Picture: ');
    }
  });
  it('drop the title line, which Devpost already shows, and no other heading', () => {
    const heads = (t: string) => t.split('\n').filter((l) => /^#{1,4} /.test(l)).length;
    for (const a of APPS) {
      expect(read(a).startsWith('# '), a).toBe(false);
      expect(heads(read(a)), a).toBeGreaterThanOrEqual(heads(source(a)) - 1);
      expect(heads(read(a)), a).toBeLessThanOrEqual(heads(source(a)) - 1);
    }
  });
  it('keep every outside link', () => {
    const outside = (t: string) => targets(t).filter((x) => /^https?:/.test(x)).sort();
    for (const a of APPS) expect(outside(read(a)), a).toEqual(outside(source(a)));
  });
  it('say the position a judge sees, not the file number: Between Queues gallery 07', () => {
    // the position is the row of the file in the upload list, which moves when a picture is added before it
    const rows = readFileSync('docs/submission/between-queues/gallery/CAPTIONS.md', 'utf8').split('\n').filter((l) => /^\|[^|]*\.png/.test(l));
    const position = rows.findIndex((l) => /^\|\s*07-/.test(l)) + 1;
    expect(position).toBeGreaterThan(7);
    expect(source('between-queues')).toContain('(gallery 07)');
    expect(read('between-queues')).toContain(`(gallery picture ${position})`);
    const zero = rows.findIndex((l) => /^\|\s*00-/.test(l)) + 1; // gallery 00, the 13th of the 15 uploaded
    expect(read('between-queues')).toContain(`(gallery picture ${zero})`);
    for (const a of APPS) expect(noCode(read(a)), a).not.toMatch(/\bgallery (?:pictures? )?0\d/i);
  });
});

describe('the Devpost paste copies, with the public repository', () => {
  const out = temp();
  const inline = temp();
  beforeAll(() => { run(['--out', out, '--public-repo', REPO]); run(['--out', inline, '--public-repo', REPO, '--inline-pictures']); });
  const read = (app: string) => readFileSync(join(out, app, 'devpost-paste.md'), 'utf8');

  it('by default point at gallery pictures by position, with no picture from the repository', () => {
    for (const a of APPS) {
      expect(relative(read(a)), a).toEqual([]);
      expect(read(a), a).not.toContain('raw.githubusercontent.com');
    }
    expect(read('between-queues')).toMatch(/^In the gallery, picture \d+: /m);
  });
  it('with --inline-pictures show every picture of the write up as a picture from the repository', () => {
    const read = (app: string) => readFileSync(join(inline, app, 'devpost-paste.md'), 'utf8');
    for (const a of APPS) {
      const wanted = (source(a).match(/!\[[^\]]*\]\((?!https?:)/g) ?? []).length;
      const got = read(a).split(`](${RAW}/docs/submission/`).length - 1;
      expect(relative(read(a)), a).toEqual([]);
      expect((read(a).match(/!\[[^\]]*\]\(https:\/\/raw\.githubusercontent\.com/g) ?? []).length, a).toBe(wanted);
      expect(got, a).toBeGreaterThanOrEqual(wanted);
    }
  });
  it('link every document a write up names', () => {
    for (const a of APPS) {
      const unlinked = [...read(a).replace(/```[\s\S]*?```/g, ' ').matchAll(/(^|[^[])`([\w./-]+\.(?:md|txt|json))`(?!\])/g)]
        .map((m) => m[2]).filter((n) => !['package.json', 'package-lock.json', 'meta.json'].includes(n));
      expect(unlinked, a).toEqual([]);
    }
  });
});

describe('each kind of target, on a small repository of its own', () => {
  const dir = temp();
  const file = (path: string, text = 'x') => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text); };
  const build = (args: string[], to: string) => { run(['--root', dir, '--out', join(dir, to), ...args]); return readFileSync(join(dir, to, 'x/devpost-paste.md'), 'utf8'); };
  beforeAll(() => {
    file('docs/submission/x/gallery/01-first.png', 'one');
    file('docs/submission/x/gallery/07-seventh.png', 'seven');
    file('docs/submission/x/gallery/00-last.png', 'last');
    file('docs/submission/x/gallery/CAPTIONS.md', '1. 01-first.png: a\n2. 07-seventh.png: b\n3. 00-last.png: c\n');
    file('docs/submission/x/stills/14-only-a-still.png', 'still');
    file('docs/submission/x/stills/15-same-as-first.png', 'one');
    file('docs/submission/x/TEST-RUN.md');
    file('docs/submission/x/PROOF.md');
    file('docs/submission/x/records/live.txt');
    file('apps/x/JUDGES.md');
    file('apps/x/package.json');
    file('apps/x/server/fairuse.ts');
    file('docs/submission/x/devpost.md', [
      '# The Name',
      '',
      '![The card](gallery/07-seventh.png)',
      '![Same screen](stills/15-same-as-first.png)',
      '',
      'It says when that read was made:',
      '',
      '![Gone](stills/14-only-a-still.png)',
      '',
      '| One | Two |',
      '| --- | --- |',
      '| ![a](stills/14-only-a-still.png) | ![b](stills/14-only-a-still.png) |',
      '',
      'See gallery 07, gallery 00 and 01, and gallery pictures 01 to 00.',
      'Open `TEST-RUN.md` first, then PROOF.md and `records/live.txt`; JUDGES.md walks it (`fairuse.ts` in the code repository), not `package.json`.',
      'A still (stills/14) and [the run](TEST-RUN.md) and [out](https://a.example/b_(c)). Use `[code](kept.md)` as written. [Install][i].',
      '',
      '[i]: https://a.example/install',
    ].join('\n'));
  });

  it('without a repository: gallery pictures by position, others dropped', () => {
    const md = build([], 'plain');
    expect(md.startsWith('In the gallery, picture 2: The card\n\nIn the gallery, picture 1: Same screen\n')).toBe(true);
    expect(md).toContain('It says when that read was made.');
    expect(md).not.toMatch(/Gone|\| One \| Two \|/);
    expect(md).toContain('See gallery picture 2, gallery pictures 3 and 1, and gallery pictures 1 to 3.');
    expect(md).toContain('the run (TEST-RUN.md in the submission folder)');
    expect(md).toContain('[out](https://a.example/b_(c))');
    expect(md).toContain('Use `[code](kept.md)` as written. [Install][i].');
    expect(md).not.toMatch(/\n\n\n/);
  });
  it('with a repository and --inline-pictures: pictures inline, every file name a link', () => {
    const md = build(['--public-repo', REPO, '--inline-pictures'], 'linked');
    const blob = `${REPO}/blob/main`;
    expect(md).toContain(`![The card](${RAW}/docs/submission/x/gallery/07-seventh.png)`);
    expect(md).toContain(`![Gone](${RAW}/docs/submission/x/stills/14-only-a-still.png)`);
    expect(md).toContain(`[\`TEST-RUN.md\`](${blob}/docs/submission/x/TEST-RUN.md)`);
    expect(md).toContain(`[PROOF.md](${blob}/docs/submission/x/PROOF.md)`);
    expect(md).toContain(`[\`records/live.txt\`](${blob}/docs/submission/x/records/live.txt)`);
    expect(md).toContain(`[JUDGES.md](${blob}/apps/x/JUDGES.md)`);
    expect(md).toContain(`[\`fairuse.ts\`](${blob}/apps/x/server/fairuse.ts)`);
    expect(md).toContain(`[stills/14](${blob}/docs/submission/x/stills/14-only-a-still.png)`);
    expect(md).toContain('not `package.json`.');
    expect(md).toContain(`[the run](${blob}/docs/submission/x/TEST-RUN.md)`);
    expect(md).toContain('gallery picture 2');
  });
  it('with a repository, by default: links stay, pictures go the plain way', () => {
    const md = build(['--public-repo', REPO], 'plain-linked');
    expect(md).toContain('In the gallery, picture 2: The card');
    expect(md).not.toContain(RAW);
    expect(md).toContain(`[PROOF.md](${REPO}/blob/main/docs/submission/x/PROOF.md)`);
  });
});
