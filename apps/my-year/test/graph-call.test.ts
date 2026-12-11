// The gateway wants the operation name twice: in the query text and as the call's own `operationName`.
import { describe, expect, it, vi } from 'vitest';

const sent: unknown[][] = [];
vi.mock('@forge/api', async (orig) => {
  const real: any = await orig();
  const requestTeamworkGraph = async (...args: unknown[]) => {
    sent.push(args);
    return { ok: true, status: 200, json: async () => ({ data: { x: 1 } }) };
  };
  return { ...real, default: { asUser: () => ({ requestTeamworkGraph }), asApp: () => ({}) } };
});

import { teamworkGraph } from '../src/jira';

describe('the call to the graph', () => {
  it('passes the query\'s own name as the operation name', async () => {
    await teamworkGraph('query midknight_someOperation($userId: ID!) { x }', { userId: 'u' });
    expect(sent[0]).toEqual(['query midknight_someOperation($userId: ID!) { x }', { userId: 'u' }, 'midknight_someOperation']);
  });
});
