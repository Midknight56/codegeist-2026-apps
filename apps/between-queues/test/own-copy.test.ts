// Round 40 (judge A, round 39, gallery 16b): for the pair "BQL unassigned" and "BQL my work", the app predicted that a
// ticket owned by someone else falls between, and its repair rewrote "BQL my work" into every ticket with an owner.
// A rule with currentUser() is a personal queue: a ticket owned by someone else sits in that person's own copy of it,
// so it is not a gap. The prediction now says so, and with nothing falling between, no repair for new tickets is offered.
import { describe, it, expect } from 'vitest';
import { possibleTickets } from '@cg/engine-between-queues';
import { possibleInScope, futureGaps } from '../server/core';

const UNASSIGNED = 'project = BQL AND assignee is EMPTY';
const MY_WORK = 'project = BQL AND assignee = currentUser()';

describe('a personal queue: a ticket someone else owns is in their own copy', () => {
  it('the owner someone else kind lands in the owner\'s own copy of "my work", not in neither queue', () => {
    const p = possibleInScope(UNASSIGNED, MY_WORK, 'project = BQL');
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    const other = p.rows.find((r) => r.assumptions.assignee === 'someone else')!;
    expect(other.group).toBe('second');
    expect(other.label).toContain("seen in the owner's own copy");
    expect(p.rows.filter((r) => r.group === 'neither' || r.group === 'both')).toEqual([]);
  });
  it('so the pair predicts nothing falling between, and no repair for new tickets rewrites "my work"', () => {
    expect(futureGaps(UNASSIGNED, MY_WORK, 'project = BQL')).toEqual([]);
  });
  it('a real gap stays a gap: with "me" and "not me", a ticket with no owner is in neither queue', () => {
    const p = possibleTickets('assignee = currentUser()', 'assignee != currentUser()');
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.rows.find((r) => r.assumptions.assignee === 'nobody')!.group).toBe('neither');
    const other = p.rows.find((r) => r.assumptions.assignee === 'someone else')!;
    expect(other.group).toBe('second');
    expect(other.label).not.toContain('own copy');
  });
  it('a rule with no currentUser() is not personal: owner someone else outside both rules still falls between', () => {
    const p = possibleTickets('assignee is EMPTY', 'assignee in (ana)');
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    const other = p.rows.find((r) => r.assumptions.assignee === 'someone else');
    if (other) expect(other.group).toBe('neither');
  });
});
