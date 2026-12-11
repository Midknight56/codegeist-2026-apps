import { describe, it, expect } from 'vitest';
import { getGate, leaks, plain, saveStatement, type ActionStore } from '../src/index';
import { record } from './helpers';

const store = (rec: ReturnType<typeof record> | null): ActionStore => ({
  record: async () => rec, saveRecord: async () => undefined, proposals: async () => [], saveProposals: async () => undefined,
  statements: async () => ({}), saveStatements: async () => undefined,
});

describe('review 12: lines on screen', () => {
  it('an outside name in a server line is swapped when Presentation view is on', () => {
    const line = 'Could not read: Teamwork Graph page contributors (x), Confluence pages (y), Confluence page history (z), Jira groups (w).';
    expect(leaks(line)).toContain('Teamwork Graph');
    expect(leaks(plain(line, true))).toEqual([]);
    expect(plain(line, false)).toBe(line);
  });
  it('no action reply says sample or an outside name', async () => {
    const out = [await getGate(store(null), {}, '2026-12-10'), await saveStatement(store(null), { kind: 'store', text: 'x' }), await saveStatement(store(record()), { kind: 'poster', text: 'x' })].join('\n');
    expect(leaks(out)).toEqual([]);
  });
  it('the indie page kind is asked for by a plain word, and still saved', async () => {
    expect(await saveStatement(store(record()), { kind: 'indie', text: 'No generative AI was used in this game.' })).toBe('Saved. The indie page statement is saved.');
  });
});
