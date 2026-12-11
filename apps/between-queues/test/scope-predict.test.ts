// A ticket outside the scope belongs to neither queue by design, so a prediction never lists one.
import { describe, expect, it } from 'vitest';
import { possibleInScope } from '../server/core';

const first = 'project = PLAT AND assignee = currentUser()';
const second = 'project = PLAT AND assignee != currentUser()';
const repaired = 'project = PLAT AND (assignee != currentUser() OR assignee is EMPTY)';
describe('round 30: predictions stay inside the scope', () => {
  it('keeps only tickets in project PLAT, and still names the ticket with no owner', () => {
    const p = possibleInScope(first, second, 'project = PLAT');
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.rows.some((r) => r.label.includes('another value'))).toBe(false);
    expect(p.rows.filter((r) => r.group === 'neither').map((r) => r.label)).toEqual(['A possible ticket: owner nobody, project PLAT']);
  });
  it('shows every kind in one queue once the rule is repaired', () => {
    const p = possibleInScope(first, repaired, 'project = PLAT');
    expect(p.ok && p.rows.every((r) => r.group === 'first' || r.group === 'second')).toBe(true);
  });
});
