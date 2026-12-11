import { describe, expect, it } from 'vitest';
import { filterPairs } from '../src/pairs';

const f = (id: string, jql: string) => ({ id, name: `F${id}`, jql });

describe('finding queue pairs among saved filters', () => {
  it('pairs two filters on the same project, names the shared part as the scope, and gives the repair', () => {
    const p = filterPairs([f('1', 'project = BQ AND assignee = currentUser() ORDER BY key'), f('2', 'project = BQ AND assignee != currentUser()')]);
    expect(p).toHaveLength(1);
    expect(p[0].scope).toBe('project = BQ');
    expect([p[0].first.id, p[0].second.id]).toEqual(['1', '2']);
    expect(p[0].why).toMatch(/no owner|empty/);
    expect(p[0].repair).toBe('project = BQ AND (assignee != currentUser() OR assignee is EMPTY)');
  });
  it('keeps the whole shared part, not only the project', () => {
    const p = filterPairs([f('1', 'project = ITS AND resolution = Unresolved AND assignee = currentUser()'), f('2', 'resolution = Unresolved AND project = ITS AND assignee != currentUser()')]);
    expect(p[0].scope).toBe('project = ITS AND resolution = Unresolved');
  });
  it('never pairs filters of different projects, or filters with no project', () => {
    expect(filterPairs([f('1', 'project = A AND assignee = currentUser()'), f('2', 'project = B AND assignee != currentUser()')])).toEqual([]);
    expect(filterPairs([f('1', 'assignee = currentUser()'), f('2', 'assignee != currentUser()')])).toEqual([]);
  });
  it('skips a filter it cannot read instead of failing', () => {
    expect(filterPairs([f('1', 'project = A AND issue WAS "x"'), f('2', 'project = A AND assignee is EMPTY'), f('3', 'project = A AND assignee is not EMPTY')])).toHaveLength(1);
  });
  it('drops pairs that are not meant to split: different fields, other statuses left out, one inside the other', () => {
    expect(filterPairs([f('1', 'project = A AND assignee is not EMPTY'), f('2', 'project = A AND "Story Points" is not EMPTY')])).toEqual([]);
    expect(filterPairs([f('1', 'project = A AND status = Open'), f('2', 'project = A AND status = Done')])).toEqual([]);
    expect(filterPairs([f('1', 'project = A AND assignee is not EMPTY'), f('2', 'project = A AND assignee = currentUser()')])).toEqual([]);
  });
  it('puts leaking splits first, then splits that hold, and gives at most 6', () => {
    const many = Array.from({ length: 6 }, (_, i) => [f(`a${i}`, `project = Z${i} AND priority = High`), f(`b${i}`, `project = Z${i} AND (priority != High OR priority is EMPTY)`)]).flat();
    const p = filterPairs([...many, f('m', 'project = Q AND assignee = currentUser()'), f('o', 'project = Q AND assignee != currentUser()')]);
    expect(p.length).toBeLessThanOrEqual(6);
    expect(p[0].scope).toBe('project = Q');
    expect(p[0].leaks).toBeGreaterThan(0);
  });
  it('folds the same two rules on several projects into one row', () => {
    const p = filterPairs([
      f('1', 'project = A AND assignee = currentUser()'), f('2', 'project = A AND assignee != currentUser()'),
      f('3', 'project = B AND assignee = currentUser()'), f('4', 'project = B AND assignee != currentUser()'),
    ]);
    expect(p).toHaveLength(1);
    expect(p[0].more).toEqual(['project = B']);
  });
  it('two identical filters are not a pair', () => {
    expect(filterPairs([f('1', 'project = A AND assignee is EMPTY'), f('2', 'project = A AND assignee is EMPTY')])).toEqual([]);
  });
});
