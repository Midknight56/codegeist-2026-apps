// The live check with a fake Jira that gives back only what Jira's own search at jira.xwiki.org returned on 9 Dec 2026
// (docs/submission/between-queues/raw/xwiki-jira-rules.json): 166 real tickets and 10 rules, key for key. Any other
// search is refused, so these counts come from recorded Jira answers, not from the app's own reader.
import { describe, expect, it } from 'vitest';
import { withinScope } from '@cg/engine-between-queues';
import { queueCheck, type Reader } from '../server/core';
import REC from '../../../docs/submission/between-queues/raw/xwiki-jira-rules.json';

const rec = REC as { scope: string; tickets: { key: string; components: string[] }[]; answers: { rule: string; keys: string[] }[] };
const all = rec.tickets.map((t) => t.key);
const asked: string[] = [];
const recorded: Reader = {
  search: async (jql) => {
    asked.push(jql);
    const keys = jql === rec.scope ? all : rec.answers.find((a) => withinScope(rec.scope, a.rule) === jql)?.keys;
    if (!keys) return { status: 400, json: { errorMessages: ['Not a recorded Jira answer.'] } };
    return { status: 200, json: { issues: keys.map((key) => ({ key })) } };
  },
  filter: async () => ({ status: 404, json: {} }),
  queue: async () => ({ status: 404, json: {} }),
};
const check = (first: string, second: string) => queueCheck(recorded, { scope: { source: 'live', jql: rec.scope, label: 'XWiki' }, first: { kind: 'typed', jql: first }, second: { kind: 'typed', jql: second } });
const R = (i: number) => rec.answers[i].rule;

describe('the live check on recorded Jira answers', () => {
  it('finds the tickets Jira itself puts in neither queue: exactly the ones with no component', async () => {
    asked.length = 0;
    const a = await check(R(0), R(1));
    const noComponent = rec.tickets.filter((t) => t.components.length === 0).map((t) => t.key).sort();
    expect(noComponent.length).toBeGreaterThan(0);
    expect([...a.missing].sort()).toEqual(noComponent);
    expect(a.total).toBe(166);
    expect(asked).toHaveLength(3);
  });
  it('the repaired rule, as Jira answered it, leaves none missing and none twice', async () => {
    const a = await check(R(0), R(2));
    expect(R(2)).toMatch(/OR component is EMPTY/);
    expect(a.missing).toEqual([]);
    expect(a.twice).toEqual([]);
  });
  it('a search Jira was never asked is a failed read, not a count', async () => {
    const a = await check(R(0), 'component = "Never recorded"');
    expect(a.state).toBe('partial');
  });
});
