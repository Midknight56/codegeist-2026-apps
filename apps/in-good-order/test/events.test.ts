// Tests on arrival: the trigger queues one delayed run, and only the newest token does the work.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, unknown>();
vi.mock('@forge/kvs', () => ({
  kvs: { get: async (k: string) => mem.get(k), set: async (k: string, v: unknown) => void mem.set(k, v), delete: async (k: string) => void mem.delete(k) },
}));
const push = vi.fn(async () => ({ jobId: 'j' }));
vi.mock('@forge/events', () => ({ Queue: class { constructor(public p: unknown) {} push = push } }));
const state = vi.fn();
const run = vi.fn();
vi.mock('../src/service', async (orig) => ({ ...(await orig<typeof import('../src/service')>()), readState: (...a: unknown[]) => state(...a), runTests: (...a: unknown[]) => run(...a) }));

import { onAttachment, runOnArrival } from '../src/events';
import * as jira from '../src/jira';

beforeEach(() => {
  mem.clear();
  push.mockClear();
  state.mockReset();
  run.mockReset();
});

describe('the trigger', () => {
  it('queues one run 20 seconds later, in the shape of async events version 3 ({ body, delayInSeconds })', async () => {
    await onAttachment({ attachment: { issueId: '10001', fileName: 'a.pdf' } });
    expect(push).toHaveBeenCalledTimes(1);
    const arg = (push.mock.calls[0] as unknown[])[0] as { body: { issueId: string; token: string }; delayInSeconds: number };
    expect(arg.delayInSeconds).toBe(20);
    expect(arg.body.issueId).toBe('10001');
    expect(mem.get('pending:10001')).toBe(arg.body.token);
  });
  it('ignores an event with no issue id', async () => {
    await onAttachment({});
    await onAttachment({ attachment: { issueId: 'not-a-number' } });
    expect(push).not.toHaveBeenCalled();
  });
});

describe('the consumer', () => {
  it('runs the tests once for the newest token, as the app, when the files changed', async () => {
    mem.set('pending:10001', 'new');
    state.mockResolvedValue({ stale: true, attachments: [{}], fairUse: { ok: true } });
    let actor = '';
    run.mockImplementation(async () => { actor = jira.currentActor(); });
    await runOnArrival({ body: { issueId: '10001', token: 'new' } });
    expect(run).toHaveBeenCalledTimes(1);
    expect(actor).toBe('app');
    expect(mem.get('pending:10001')).toBeUndefined();
  });
  it('does nothing for an older token', async () => {
    mem.set('pending:10001', 'new');
    await runOnArrival({ body: { issueId: '10001', token: 'old' } });
    expect(state).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });
  it('does not test again when nothing changed, nothing is attached, or the fair use is spent', async () => {
    for (const s of [{ stale: false, attachments: [{}], fairUse: { ok: true } }, { stale: true, attachments: [], fairUse: { ok: true } }, { stale: true, attachments: [{}], fairUse: { ok: false } }]) {
      mem.set('pending:10001', 't');
      state.mockResolvedValue(s);
      await runOnArrival({ body: { issueId: '10001', token: 't' } });
    }
    expect(run).not.toHaveBeenCalled();
  });
  it('does not fail when the request is gone', async () => {
    mem.set('pending:10001', 't');
    state.mockRejectedValue(new jira.JiraError('gone', 404));
    await expect(runOnArrival({ body: { issueId: '10001', token: 't' } })).resolves.toBeUndefined();
  });
});
