// The top of a check says the one thing to do next, in a line under the verdict.
import { describe, expect, it } from 'vitest';
import { nextAction } from '../static/desk/src/model';
import fs from 'node:fs';
import path from 'node:path';

const app = fs.readFileSync(path.join(__dirname, '../static/desk/src/App.tsx'), 'utf8');
const base = { level: 'review', newCount: 3, oldCount: 1, canApprove: true, approved: false, refused: false, nothingNew: false };

describe('the next action', () => {
  it('a version on the malicious list is not approved', () => {
    expect(nextAction({ ...base, level: 'blocked' })).toBe('Do not approve it. This version is on the public list of malicious packages.');
  });
  it('an approved version sends the reader to the line for package.json', () => {
    expect(nextAction({ ...base, approved: true })).toBe('Copy the line under "Approved" into package.json, so the build holds this version to the approval.');
  });
  it('a refused version says nothing more is needed', () => {
    expect(nextAction({ ...base, refused: true })).toContain('refused');
  });
  it('a person who cannot approve is told to open a request', () => {
    expect(nextAction({ ...base, canApprove: false })).toBe('Open a request. A Jira administrator decides.');
  });
  it('nothing new asks for one reason', () => {
    expect(nextAction({ ...base, newCount: 0, nothingNew: true })).toBe('Give one reason and approve. Nothing here is new.');
  });
  it('new findings ask for a reason each, or a refusal', () => {
    expect(nextAction(base)).toBe('Give the 3 new findings a reason and approve, or refuse with a reason.');
    expect(nextAction({ ...base, newCount: 1 })).toBe('Give the 1 new finding a reason and approve, or refuse with a reason.');
  });
});

describe('the check', () => {
  it('shows the line under the verdict, and the Approval heading can be reached from it', () => {
    const top = app.slice(app.indexOf('<div className={`verdict ${check.verdict.level}`}'), app.indexOf('<div className={`verdict ${check.verdict.level}`}') + 700);
    expect(top).toContain('nextAction(');
    expect(app).toContain('<h3 id="approval">Approval</h3>');
  });
});
