// The trap shapes seen in 10 public Atlassian Community threads (links in docs/submission/between-queues/SOURCES.md),
// each run here as a rule we wrote with the same shape: the same field and the same operator. Atlassian's Community
// terms do not let us copy posts, so no posted rule or sentence is copied here; the thread number only says where the
// shape was seen. The posted rules as run are in the private repository (docs/reports/between-queues/real/).
import { describe, it, expect } from 'vitest';
import { checkFix } from '../src';

const v = (keep: string, rule: string, scope?: string) => {
  const r = checkFix(keep, rule, scope);
  if (!r.ok) throw new Error(r.reason);
  return r;
};

describe('the asker shapes, beside the queue each is meant to complete', () => {
  it('as seen in thread 1044092: owner != me inside one project loses the tickets nobody owns', () => {
    const r = v('project = P AND assignee = currentUser()', 'project = P AND assignee != currentUser()');
    expect(r.neither).toEqual(['owner nobody']);
    expect(r.both).toEqual([]);
  });
  it('as seen in thread 1821003: labels != one label inside one project loses tickets with no label', () => {
    expect(v('project = P AND labels = urgent', 'project = P AND labels != urgent').neither).toEqual(['labels empty']);
  });
  it('as seen in thread 393249: fixVersion = and != one version together miss the tickets with no fix version', () => {
    expect(v('project = P and fixVersion = 2.0', 'project = P and fixVersion != 2.0').neither).toEqual(['fixversion empty']);
  });
  it('as seen in thread 1230564: component not in two values loses tickets with no component', () => {
    expect(v('component in (api, web)', 'component not in (api, web)').neither).toEqual(['component empty']);
  });
});

const OURS = 'project = P AND status in ("Open", "Blocked")';
describe('the answer shapes', () => {
  it('as seen in thread 1044092: owner != me OR owner empty, in brackets, is correct', () => {
    const r = v('project = P AND assignee = currentUser()', 'project = P AND (assignee != currentUser() OR assignee is empty)');
    expect([r.neither, r.both, r.outside, r.none]).toEqual([[], [], [], false]);
  });
  it('as seen in thread 2276735: component not in two values OR component empty is correct', () => {
    const r = v('component in (api, web)', 'component not in (api, web) or component is empty');
    expect([r.neither, r.both]).toEqual([[], []]);
  });
  it('as seen in thread 2276735: two != joined with OR take the tickets of both values too', () => {
    const r = v('component in (api, web)', 'component != api OR component != web OR component is empty');
    expect(r.both).toEqual(expect.arrayContaining(['component api', 'component web']));
  });
  it('as seen in thread 2558877: OR owner empty with no brackets takes unowned tickets from every project', () => {
    const r = v(`${OURS} AND assignee in (ana, ben)`, `${OURS} AND assignee not in (ana, ben) or assignee is empty`, OURS);
    expect(r.outside.some((w) => w.includes('project another value') && w.includes('owner nobody'))).toBe(true);
  });
  it('as seen in thread 2558877: the same rule with brackets stays inside the project', () => {
    const r = v(`${OURS} AND assignee in (ana, ben)`, `${OURS} AND (assignee not in (ana, ben) or assignee is empty)`, OURS);
    expect([r.neither, r.both, r.outside]).toEqual([[], [], []]);
  });
  it('as seen in thread 393249: != one version AND empty, joined with AND, finds no ticket at all', () => {
    expect(v('project = P and fixVersion = 2.0', '(project = P and fixVersion != 2.0) and (project = P and fixVersion is empty)').none).toBe(true);
  });
  it('as seen in thread 1343713: labels not in two values OR labels empty with no brackets reaches other projects', () => {
    const r = v('project = P AND labels in (ops, docs)', 'project = P AND labels not in (ops, docs) OR labels is empty');
    expect(r.outside).toEqual(['labels empty, project another value']);
  });
});
