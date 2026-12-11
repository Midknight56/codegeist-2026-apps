// Teams that could not be read must not be told to a person as a failure of the route answer (seen in a sibling app, 7 Dec 2026).
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const panel = vi.fn();
vi.mock('../src/panel', async (orig) => ({ ...(await orig<typeof import('../src/panel')>()), panelFor: (...a: unknown[]) => panel(...a) }));

import { whoCanApprove } from '../src/actions';

const view = { counterparty: 'Acme', approvers: ['Dana'], needed: 1, line: '', decides: [], valid: true, viewerIsKeeper: true, mustStepOut: false };
const ask = async (couldNotRead: string | null) => {
  panel.mockResolvedValue({ ...view, couldNotRead });
  return JSON.parse(await whoCanApprove({ issueKey: 'PG-1' }, { principal: { accountId: 'k' } }));
};

describe('what the agent is told when the teams cannot be read', () => {
  it('says it is only about who can stand in, and the answer stands', async () => {
    const out = await ask('Could not read: teams. The app uses the named deputy or the register keeper instead.');
    expect(out.deputyNote).toBe('Only about who can stand in, not about this answer. This is not an error and it blocks nothing. Could not read: teams. The app uses the named deputy or the register keeper instead.');
    expect(out).not.toHaveProperty('couldNotRead');
    expect((await ask(null)).deputyNote).toBeNull();
  });
  it('and the agent is told the same in its own instructions', () => {
    const prompt = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8').split('prompt: |')[1].split('conversationStarters')[0];
    expect(prompt).toContain('deputyNote is only about who can stand in. It is never an error and never blocks an approval.');
  });
});
