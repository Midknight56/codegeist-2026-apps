// Seen live (7 Dec 2026): every document passed, and the agent answered "There is an error preventing further processing: Could not
// read: teams". The note must say it is only about who to hand to, and the request's state comes from the documents. Written first.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

let line: string | null = 'Could not read: teams. The app shows the project lead instead.';
// the calls are counted against the monthly use, which is kept in app storage
vi.mock('@forge/kvs', () => ({ kvs: { get: async () => undefined, set: async () => {}, delete: async () => {} } }));
vi.mock('../src/graph', () => ({ handTo: async () => ({ handTo: { label: 'Priya Nair', from: 'fallback' }, couldNotRead: line }) }));
let lock: { ok: boolean; reason?: string } = { ok: true };
vi.mock('../src/service', async (orig) => ({
  ...(await orig<typeof import('../src/service')>()),
  readState: async () => ({ report: { slots: [] }, stale: false, summaryLine: '6 documents needed. 6 pass.', lock, completed: null, seenBefore: [], projectKey: 'IGO', attachments: [], fairUse: { ok: true } }),
}));

import { documentsStatus } from '../src/actions';

const ask = async () => JSON.parse(await documentsStatus({ issueKey: 'IGO-2' }));

describe('what the agent is told when the teams cannot be read', () => {
  it('says the request is not blocked, and that the note is only about who to hand to', async () => {
    const out = await ask();
    expect(out.requestBlocked).toBe(false);
    expect(out.handToNote).toBe('Only about who to hand to, not about the request. This is not an error and it blocks nothing: the state of the request comes from the documents. Could not read: teams. The app shows the project lead instead.');
    expect(out).not.toHaveProperty('couldNotRead');
  });
  it('says blocked only when the documents block it, and gives no note when there is nothing to say', async () => {
    lock = { ok: false, reason: '3 required documents do not pass' };
    line = null;
    const out = await ask();
    expect([out.requestBlocked, out.handToNote]).toEqual([true, null]);
  });
  it('and the agent is told the same in its own instructions', () => {
    const prompt = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8').split('prompt: |')[1].split('conversationStarters')[0];
    expect(prompt).toContain('handToNote is only about who to hand to. It is never an error and never blocks a request.');
  });
});
