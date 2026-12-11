// A source that could not be read must not be told to a person as a failure of the whole answer (seen in a sibling app, 7 Dec 2026).
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { sampleYear } from '@cg/engine-my-year';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const readLedger = vi.fn();
vi.mock('../src/read', () => ({ readLedger: (...a: unknown[]) => readLedger(...a) }));

import { myCounts, myForgottenWork, myLedger } from '../src/actions';

const sam = sampleYear();
const ctx = { principal: { accountId: sam.ledger.person } };
const unread = [{ source: 'reviews, goals and teams', reason: 'the Teamwork Graph gave no answer' }];

describe('what the agent is told when a source cannot be read', () => {
  it('every answer says it is not an error and the answer stands', async () => {
    for (const fn of [myCounts, myLedger, myForgottenWork]) {
      mem.clear();
      readLedger.mockResolvedValue({ ledger: { ...sam.ledger, couldNotRead: unread }, notes: { ms: 1 } });
      const out = JSON.parse(await fn({}, ctx));
      expect(out.notCounted).toEqual({ note: 'This is not an error. The answer stands. Only these could not be read in full.', sources: unread });
      expect(out).not.toHaveProperty('couldNotRead');
    }
  });
  it('and says nothing when everything was read', async () => {
    mem.clear();
    readLedger.mockResolvedValue({ ledger: { ...sam.ledger, couldNotRead: [] }, notes: { ms: 1 } });
    expect(JSON.parse(await myCounts({}, ctx)).notCounted).toBeNull();
  });
  it('and the agent is told the same in its own instructions', () => {
    const prompt = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8').split('prompt: |')[1].split('conversationStarters')[0];
    expect(prompt).toContain('notCounted is never an error.');
  });
});
