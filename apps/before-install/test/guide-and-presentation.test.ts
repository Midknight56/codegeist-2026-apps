// Behaviour held here: guide and presentation.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { P, setPresentation } from '../static/desk/src/model';

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'static', 'desk', 'src', 'App.tsx'), 'utf8');
const css = fs.readFileSync(path.join(root, 'static', 'desk', 'src', 'styles.css'), 'utf8');
const main = fs.readFileSync(path.join(root, 'static', 'desk', 'src', 'main.tsx'), 'utf8');
const devpost = fs.readFileSync(path.join(root, '..', '..', 'docs', 'submission', 'before-install', 'devpost.md'), 'utf8');
const part = (from: string, to: string) => app.slice(app.indexOf(from), app.indexOf(to));

describe('the write up walks the same way as the guide', () => {
  it('refuses the harmful example and expects three checks', () => {
    const tryIt = devpost.slice(devpost.indexOf('Try it:'), devpost.indexOf('## Judging criteria'));
    expect(tryIt).toContain('refuse');
    expect(tryIt).toContain('garden-seed-index');
    expect(tryIt).not.toContain('2 checks');
  });
});

describe('words in the Presentation view', () => {
  it('does not say "example" twice', () => {
    const line = app.match(/This is a built in [^']*/)![0];
    setPresentation(true);
    expect(P(line).match(/example/g)?.length ?? 0).toBeLessThanOrEqual(1);
    setPresentation(false);
  });
});

describe('the screens', () => {
  it('counts the sample checks instead of saying two', () => {
    expect(app).not.toContain('and 2 checks.');
  });
  it('shows the lines around a finding', () => {
    expect(part('function Diff(', 'function Approved(')).toContain('open.around');
  });
  it('compares two chosen versions, and shows what is open in the boxes', () => {
    const c = part('function CheckScreen(', 'const sev =');
    expect(c).toContain('Compare with');
    expect(c).toContain('check.name');
  });
  it('filters the decisions', () => {
    expect(part('function Approved(', 'function Lockfile(')).toContain('Search the decisions');
  });
  it('follows the light theme of the site', () => {
    expect(css).toContain("html[data-color-mode='light']");
    expect(main).toContain('theme.enable()');
  });
});

describe('the first screen says who it is for, and the approved table keeps a name whole', () => {
  const first = app;
  it('has one line naming the person it is for', () => {
    expect(app).toContain('For the tech lead who is asked to approve a dependency update.');
  });
  it('does not break a package name in the table of approvals', () => {
    const css = fs.readFileSync(path.join(root, 'static', 'desk', 'src', 'styles.css'), 'utf8');
    expect(css).toContain('td.pkgname { white-space: nowrap; }');
    expect(app.slice(app.indexOf('export function Approved('), app.indexOf('export function Approved(') + 4000)).toContain('<td className="mono pkgname">{a.name}</td>');
    expect(first.length).toBeGreaterThan(0);
  });
});

describe('the first screen says who may approve', () => {
  it('names the default and the switch that widens it', () => {
    expect(app).toContain('Approving needs a Jira administrator by default. Settings can let the administrators of the request project approve too.');
  });
});

describe('a check that fails does not leave the last result under its error', () => {
  it('clears the old result before it shows the error', () => {
    const body = app.slice(app.indexOf('const open = async ('), app.indexOf('const open = async (') + 700);
    expect(body).toContain('if (!r.ok) { setCheck(null); setError(r.error); return; }');
  });
});

describe('the carried-reasons screen reads as one job, not two', () => {
  it('writes a correct count, and hides the one-reason box when every old line has a reason', () => {
    expect(app).toContain("Give a reason for the {counted.length - keptCount} {counted.length - keptCount === 1 ? 'other' : 'others'}");
    expect(app).toContain('const oldEmpty = oldLines.filter((f) => !(reasons[f.id] ?? \'\').trim());');
    expect(app).toContain('{!nothingNew && oldEmpty.length > 1 && (');
  });
});
