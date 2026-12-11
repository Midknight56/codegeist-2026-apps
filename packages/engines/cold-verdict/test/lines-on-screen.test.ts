// Lines on screen.
import { describe, it, expect } from 'vitest';
import { getLotLedger, judgeRecord, leaks, plain, strings, type CvStore } from '../src/index';

const empty: CvStore = { data: async () => null, notesOf: async () => ({}), saveNote: async () => undefined, proposals: async () => [], saveProposals: async () => undefined };

describe('review 12: lines on screen', () => {
  it('an outside name in a server line is swapped when Presentation view is on', () => {
    const line = 'Could not read: Teamwork Graph teams (x), Jira groups (y).';
    expect(leaks(line)).toContain('Teamwork Graph');
    expect(leaks(plain(line, true))).toEqual([]);
    expect(plain(line, false)).toBe(line);
  });
  it('no action reply on an empty app says sample', async () => {
    expect(leaks([await getLotLedger(empty, { lot: 'x' }), await judgeRecord(empty, { ticket: 'x' })].join('\n'))).toEqual([]);
  });
  it('no sentence of the method words is over 30 words, quotes apart', () => {
    for (const s of [strings(false).methodHeat, strings(true).methodHeat]) {
      for (const sentence of s.split(/[.] /)) expect(sentence.split(' ').length, sentence).toBeLessThanOrEqual(30);
    }
  });
});
