// A removal that Jira refuses says why where the button is, and offers to take the sample out of the app only.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');

describe('removing the sample', () => {
  it('says what went wrong beside the button, and offers "Forget the starter data"', () => {
    expect(app).toContain('{problem && ');
    expect(app).toContain('Forget the starter data');
    expect(app).toContain('{ forget: true }');
  });
});

describe('the panel of a decided version', () => {
  it('does not tell anyone to decide it', () => {
    const panel = app.slice(app.indexOf('export function IssuePanel'));
    expect(panel).toContain("out.decision?.state === 'approved'");
    expect(panel).toContain('Do not install this version.');
  });
});
