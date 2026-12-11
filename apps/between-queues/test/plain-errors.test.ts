// A page Jira did not send back is said in plain words, never in Jira's own error text.
import { describe, expect, it } from 'vitest';
import { readKeys, type Reader } from '../server/core';

describe('round 29: a failed page is said in plain words', () => {
  it('does not put the thrown Jira words on screen, and says what to do', async () => {
    const r: Reader = { search: async () => { throw new Error('Service Unavailable'); }, filter: async () => ({ status: 404, json: {} }), queue: async () => ({ status: 404, json: {} }) };
    const got = await readKeys(r, 'project = BQL');
    expect(got.read.complete).toBe(false);
    const detail = (got.read as { detail?: string }).detail ?? '';
    expect(detail).not.toContain('Service Unavailable');
    expect(detail).toBe('Jira did not answer this time.');
  });
  it('does the same when Jira answers 503 with its own words', async () => {
    const r: Reader = { search: async () => ({ status: 503, json: { errorMessages: ['Service Unavailable'] } }), filter: async () => ({ status: 404, json: {} }), queue: async () => ({ status: 404, json: {} }) };
    const got = await readKeys(r, 'project = BQL');
    expect((got.read as { detail?: string }).detail).toBe('Jira did not answer this time.');
  });
});
