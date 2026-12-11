import { describe, it, expect } from 'vitest';
import { emptyRecord, mergeWork, readReport, workFromIssues } from '../src/index';

const ada = { accountId: 'u1', displayName: 'Ada Bell', accountType: 'atlassian' };
const robot = { accountId: 'app-1', displayName: 'Some app', accountType: 'app' };
const portal = { accountId: 'c-1', displayName: 'A Customer', accountType: 'customer' };

// a work item shaped like IGO-1: assigned, made by an app, no logged time, one status change, not finished
const likeIgo1 = {
  fields: { assignee: ada, reporter: robot, resolutiondate: null, comment: { comments: [] }, worklog: { worklogs: [] } },
  changelog: { histories: [{ author: robot, created: '2026-12-07T10:00:00.000+0000', items: [{ field: 'status' }] }] },
};

describe('reading the work of a project says what it found', () => {
  it('a person who is only assigned has no days, and the line says so with the rule', () => {
    const found = workFromIssues([likeIgo1]);
    expect(found).toEqual([]);
    expect(readReport([likeIgo1], found, 0, false)).toBe(
      'Read 1 work item. 0 people had work, 0 new to the record. 1 person is assigned but has no days of work yet. A day counts when a person finishes an item, changes its status, comments on it or logs time on it.',
    );
  });
  it('counts two assigned people, each once, and leaves out a person who has work', () => {
    const bo = { accountId: 'u2', displayName: 'Bo Lind' };
    const cy = { accountId: 'u3', displayName: 'Cy Park' };
    const issues = [likeIgo1, likeIgo1, { fields: { assignee: bo } }, { fields: { assignee: cy, resolutiondate: '2026-03-04T10:00:00.000+0000' } }];
    const found = workFromIssues(issues);
    expect(readReport(issues, found, 1, false)).toContain('1 person had work, 1 new to the record. 2 people are assigned but have no days of work yet.');
  });
  it('says nothing extra when everyone assigned has work', () => {
    const issues = [{ fields: { assignee: ada, resolutiondate: '2026-03-04T10:00:00.000+0000' } }];
    expect(readReport(issues, workFromIssues(issues), 1, false)).toBe('Read 1 work item. 1 person had work, 1 new to the record.');
    expect(readReport(issues, workFromIssues(issues), 1, true)).toBe('Read 1 work item. 1 person had work, 1 new to the record. Only the newest 500 items were read. Press Read older work for the next ones.');
  });
  it('never adds an app or a customer, from any field', () => {
    const issues = [{ fields: { assignee: robot, reporter: robot, resolutiondate: '2026-03-04T10:00:00.000+0000', comment: { comments: [{ author: portal, created: '2026-03-04T10:00:00.000+0000' }, { author: robot, created: '2026-03-05T10:00:00.000+0000' }] }, worklog: { worklogs: [{ author: robot, started: '2026-03-06T09:00:00.000+0000' }] } } }];
    const found = workFromIssues(issues);
    expect(found).toEqual([]);
    expect(mergeWork(emptyRecord('x'), found).record.people).toEqual([]);
    expect(readReport(issues, found, 0, false)).toBe('Read 1 work item. 0 people had work, 0 new to the record.');
  });
});
