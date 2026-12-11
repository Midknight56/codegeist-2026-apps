import { describe, it, expect, vi } from 'vitest';

// The screens save on every key press. The bridge is stood in: the first save is slow, as a network can be.
const site = vi.hoisted(() => {
  (globalThis as any).window = { parent: {} };
  return { landed: [] as string[], delays: [40, 0, 0] };
});
vi.mock('@forge/bridge', () => ({ invoke: async (fn: string, p: any) => {
  await new Promise((r) => setTimeout(r, site.delays.shift() ?? 0));
  site.landed.push(p?.v ?? fn);
  return { ok: true };
} }));

import { call } from '../static/ui/src/backend';

describe('saves land in the order they were made', () => {
  it('an older save never lands last, and a read waits for the saves before it', async () => {
    await Promise.all([call('saveSettings', { v: 'E' }), call('saveSettings', { v: 'EO' }), call('readSomething', { v: 'read' })]);
    expect(site.landed).toEqual(['E', 'EO', 'read']);
  });
});
