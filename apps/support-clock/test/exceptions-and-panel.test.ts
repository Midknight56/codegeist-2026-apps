// Behaviour held here: exceptions and panel.
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, evaluate } from '@cg/engine-support-clock';
import { PanelView, Candidates, OwnerProjects } from '../static/desk/src/App';
import { P, setPresentation } from '../static/desk/src/model';

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', '..', '..', ...p), 'utf8');
const app = read('apps', 'support-clock', 'static', 'desk', 'src', 'App.tsx');
const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};

describe('an exception holds from the day it was decided', () => {
  it('does not hold a board that looks at an earlier day', () => {
    const c = { id: 'u-1', name: 'x', product: 'nodejs', version: '20', matters: 'normal' as const, decision: { kind: 'exception' as const, reason: 'r', approver: 'A', decidedAt: '2026-12-01', until: '2027-01-01' } };
    expect(evaluate(c, undefined, '2026-11-01', DEFAULT_SETTINGS).held).toBeNull();
    expect(evaluate(c, undefined, '2026-12-01', DEFAULT_SETTINGS).held).toBe('exception');
  });
});

describe('the panel does not say a past date in two tenses, and leads into the app', () => {
  it('shows the label once and a button', () => {
    const item = { component: { id: 'u-1', name: 'Old workers', product: 'nodejs', version: '20' }, label: 'Support ended on 30 Apr 2026', display: 'red', end: { date: '2026-04-30' }, daysLeft: -200 };
    const out = draw(PanelView, { item, onOpen: none });
    expect(out).toContain('Support ended on 30 Apr 2026');
    expect(out).not.toContain('Support ends 30 Apr 2026');
    expect(out).toContain('Open Support Clock');
  });
});

describe('what the files hold can always be added', () => {
  it('offers a product to pick where none was recognised, and the suggested names as buttons', () => {
    const out = draw(Candidates, { list: [{ key: 'a', name: 'acme/db', proposal: { productText: 'acme/db', version: '', where: 'Dockerfile line 1' }, reason: 'No product matches', suggestions: [{ name: 'postgresql', label: 'PostgreSQL' }] }], index: [{ name: 'nodejs', label: 'Node.js' }], asOf: '2026-12-15', onPick: none, onRelease: none, onName: none, onEdit: none, onAccept: none, onSkip: none });
    expect(out).toContain('<option value="nodejs">Node.js</option>');
    expect(out).toContain('>PostgreSQL</button>');
  });
});

describe('each owner may have a project', () => {
  it('lists the owners with a picker', () => {
    const out = draw(OwnerProjects, { owners: ['Payments team'], projects: [{ key: 'PAY', name: 'Payments' }], chosen: {}, disabled: false, onChange: none });
    expect(out).toContain('Payments team');
    expect(out).toContain('Payments (PAY)');
  });
});

describe('the screens', () => {
  it('put no link inside a button', () => {
    expect(app).not.toMatch(/<button key=\{i\.component\.id\} className=\{`card-mini/);
  });
  it('forget the day one looked at when the starter data is loaded or removed', () => {
    const load = app.slice(app.indexOf('const loadSample'), app.indexOf('const removeSample'));
    expect(load).toContain("look('')");
  });
  it('does not repeat itself in Presentation view', () => {
    setPresentation(true);
    expect(P('Only product names leave this site, to read the public list at endoflife.date.')).not.toMatch(/public list at the public/);
    setPresentation(false);
  });
});

describe('the words match the code', () => {
  it('names the live picture of the answer, and walks a judge through a dropped file', () => {
    expect(read('docs', 'submission', 'support-clock', 'devpost.md')).toContain('24-real-site-check-a-file');
    expect(read('apps', 'support-clock', 'JUDGES.md')).toContain('Dockerfile');
  });
});
