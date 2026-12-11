/// <reference types="node" />
// First button and untidy file.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildSample, judge, leaks, readLogger, strings } from '../src';

describe('the first button says the same words in both views', () => {
  it('names the lot it loads, with no sample word', () => {
    expect(strings(false).loadSample).toBe('Load lot L-2291');
    expect(strings(true).loadSample).toBe('Load lot L-2291');
    expect(leaks(strings(true).loadSample)).toEqual([]);
  });
  it('is named by the line under it, so that line is not read as being about the other button', () => {
    for (const p of [false, true]) expect(strings(p).firstRunNote.startsWith('Lot L-2291')).toBe(true);
  });
});

describe('the untidy file in the guide', () => {
  const guide = readFileSync(fileURLToPath(new URL('../../../../apps/cold-verdict/JUDGES.md', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
  const block = /```\n\s*(Device report[\s\S]*?)\n\s*```/.exec(guide)?.[1];
  const text = (block ?? '').split('\n').map((l) => l.trim()).join('\n');

  it('is read as it is: lines above the table, semicolons, a comma in the number', () => {
    const read = readLogger(text);
    expect(read.ok).toBe(true);
  });
  it('is rejected by rule 3, with the words the guide says to expect', () => {
    const sample = buildSample();
    const j = judge({ read: readLogger(text), profile: sample.profile });
    expect(j.verdict.verdict).toBe('reject');
    expect(j.verdict.ruleNo).toBe(3);
    expect(guide).toContain(j.verdict.words);
  });
});
