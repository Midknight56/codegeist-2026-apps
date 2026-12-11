// Round 39: the watch runs once a day. Nothing a person reads (the page, the server's words, the Rovo prompts, the skill,
// the judge files) may still say it runs every hour. File names of past records are not words a person reads as a claim.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { DOCS } from './judge-docs';

const ROOT = path.join(__dirname, '..', '..', '..');
const HOUR = /\bhourly\b|\b(?:every|each|an|full|next) hour\b/i;
// a file name such as 14-daily-watch-failed.png or raw/hourly-watch-log-dev-2026-12-09.txt
const FILE = /[\w./-]*hourly[\w./-]*\.(?:png|txt|json|md|mp4|jpg)/gi;
// the picture tools too: gallery-shots draws each gallery picture's title into the picture
const code = ['apps/between-queues/static/page/src', 'apps/between-queues/server', 'apps/between-queues/tools'].flatMap((d) =>
  fs.readdirSync(path.join(ROOT, d)).filter((f) => /\.(?:tsx?|mjs)$/.test(f)).map((f) => `${d}/${f}`));
// printed words in code: string literals and JSX text. A stored value read for old records ('hourly' in a type or a
// comparison) is not printed.
const printed = (src: string) => [...src.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`|>([^<>{}\n]+)</g)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4] ?? '')
  .filter((t) => t !== 'hourly');

describe('round 39: no word says the watch runs every hour', () => {
  it('the page, the server and the picture tools print no hour word', () => {
    const hits = code.flatMap((f) => printed(fs.readFileSync(path.join(ROOT, f), 'utf8')).filter((t) => HOUR.test(t.replace(FILE, ''))).map((t) => `${f}: ${t.slice(0, 80)}`));
    expect(hits).toEqual([]);
  });
  it('the manifest prompts and the skill say no hour word', () => {
    for (const f of ['apps/between-queues/manifest.yml', 'apps/between-queues/skills/check-two-queue-rules/SKILL.md']) {
      expect(fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').filter((l) => HOUR.test(l)), f).toEqual([]);
    }
  });
  it('the judge files say no hour word about the watch', () => {
    const hits: string[] = [];
    for (const f of DOCS) {
      fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').forEach((l, i) => { if (HOUR.test(l.replace(FILE, ''))) hits.push(`${f}:${i + 1}: ${l.replace(FILE, '').match(HOUR)![0]}`); });
    }
    console.log(`Watch words: ${DOCS.length} judge files, ${hits.length} hour words${hits.length ? '\n' + hits.join('\n') : ''}`);
    expect(hits).toEqual([]);
  });
});
