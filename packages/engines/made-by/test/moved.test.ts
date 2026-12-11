import { describe, it, expect } from 'vitest';
import { readReport, workFromIssues } from '../src/index';

const ada = { accountId: 'u1', displayName: 'Ada Bell', accountType: 'atlassian' };
const robot = { accountId: 'app-1', displayName: 'Automation', accountType: 'app' };
const change = (author: object, created: string, field: string) => ({ author, created, items: [{ field }] });
const item = (...histories: object[]) => ({ fields: { assignee: ada, resolutiondate: null }, changelog: { histories } });

describe('a status change is a day of work for the person who made it', () => {
  it('counts the day of each status change a person made, each day once', () => {
    const issues = [item(change(ada, '2026-03-02T09:00:00.000+0000', 'status'), change(ada, '2026-03-02T15:00:00.000+0000', 'status'), change(ada, '2026-03-05T09:00:00.000+0000', 'status'))];
    expect(workFromIssues(issues)).toEqual([{ accountId: 'u1', name: 'Ada Bell', dates: ['2026-03-02', '2026-03-05'] }]);
  });
  it('never counts a change made by an app or automation account', () => {
    expect(workFromIssues([item(change(robot, '2026-03-02T09:00:00.000+0000', 'status'))])).toEqual([]);
  });
  it('a change to another field is not a status change', () => {
    expect(workFromIssues([item(change(ada, '2026-03-02T09:00:00.000+0000', 'summary'), change(ada, '2026-03-03T09:00:00.000+0000', 'assignee'))])).toEqual([]);
  });
  it('the line after reading names the status change in its rule', () => {
    const issues = [item()];
    expect(readReport(issues, workFromIssues(issues), 0, false)).toContain('A day counts when a person finishes an item, changes its status, comments on it or logs time on it.');
  });
});
