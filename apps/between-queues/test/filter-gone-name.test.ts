// Round 38: a gone saved filter is named by its name when the app knows it, not by a raw id.
import { describe, it, expect } from 'vitest';
import { resolveRule } from '../server/core';

const gone = { filter: async () => ({ status: 404, json: { errorMessages: ['The selected filter is not available to you.'] } }) } as any;

describe('round 38: a gone filter by name', () => {
  it('names the filter when the check knows its name', async () => {
    const r = await resolveRule(gone, { kind: 'filter', id: '10268', name: 'BQL common' });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.read.detail).toBe('The saved filter "BQL common" is gone, or you cannot see it.');
  });
  it('falls back to the id when the name is not known', async () => {
    const r = await resolveRule(gone, { kind: 'filter', id: '10268' });
    expect(!r.ok && r.read.detail).toBe('Filter 10268 is gone, or you cannot see it.');
  });
});
