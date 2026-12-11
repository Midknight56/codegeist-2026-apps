// Round 49 (round 48: A 18, B 18). Two text fixes. Each test failed on main 456b344e first.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

const ROOT = path.resolve(__dirname, '../../..');
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');

describe('round 49', () => {
  it('the table says a service desk queue edit waits for the daily run, in the Between Queues row (judge B)', () => {
    const row = read('docs/submission/between-queues/devpost.md').split('\n').find((l) => l.startsWith('| Between Queues | Yes |'))!;
    expect(row.split('|').map((c) => c.trim()).filter(Boolean).pop()).toMatch(/at once on a saved filter edit; a service desk queue edit is caught later, once a day/);
  });
  it('the guide says why the live BQL pictures read 11 and 12 tickets, right after step 2 (judge A)', () => {
    const j = read('apps/between-queues/JUDGES.md');
    const a1 = j.slice(j.indexOf('## A1.'), j.indexOf('3. Press "Preview the repair", "Save as a check"'));
    expect(a1).toMatch(/BQL-11 \(label docs\) and BQL-12 \(label perf, made at 2:55 PM\), both added by hand on 10 Dec 2026/);
    expect(a1).toMatch(/read 11 and 12 tickets[^.]*; a fresh sample gives 10\./);
  });
});
