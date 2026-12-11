// Behaviour held here: guide and first screen.
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PanelView, Rejections, Answers, FirstRun } from '../static/desk/src/App';
import { emptyState, setPresentation } from '../static/desk/src/model';

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', '..', '..', ...p), 'utf8');
const app = read('apps', 'first-pass', 'static', 'desk', 'src', 'App.tsx');
const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};

describe('the guide can be walked in order', () => {
  it('opens the work item before the blocker is cleared', () => {
    const g = read('apps', 'first-pass', 'JUDGES.md');
    expect(g.indexOf('named under the data form blocker')).toBeLessThan(g.indexOf('pocket-garden-2.4.0-clean.ipa'));
  });
});

describe('the first screen says what the button makes, also in Presentation view', () => {
  it('names versions and work items', () => {
    setPresentation(true);
    const out = draw(FirstRun, { canAdmin: true, onSample: none, onOwn: none, busy: false, presentation: true });
    setPresentation(false);
    expect(out).toContain('2 versions');
    expect(out).toContain('work items');
  });
});

describe('a rejection starts on a store that is switched on', () => {
  it('picks the first of them', () => {
    const s = emptyState();
    const out = draw(Rejections, { state: { ...s, settings: { ...s.settings, stores: ['google'] } }, update: none });
    expect(out).toMatch(/<option value="google" selected=""/);
  });
});

describe('a number is saved when it is finished, and an answer can be taken back', () => {
  const s = emptyState();
  const out = draw(Answers, { state: { ...s, settings: { ...s.settings, stores: ['google'] } }, items: [], update: none, focus: null });
  it('does not save on every key', () => {
    expect(app).not.toMatch(/type="number" value=\{a === undefined/);
  });
  it('lets "Not answered" be chosen again', () => {
    expect(app).not.toContain("e.target.value !== '' && set(q.id, e.target.value === 'true')");
    expect(out).toContain('Not answered');
  });
});

describe('a tag switch looks like a switch', () => {
  it('marks the ones that are on with more than colour', () => {
    const out = draw(PanelView, { facts: { setUp: true, releases: [], tags: ['ads'], questions: [], done: false }, canEdit: true, onTag: none, onOpen: none });
    expect(out).toMatch(/aria-pressed="true"[^>]*>✓ ads</);
    expect(out).toMatch(/aria-pressed="false"[^>]*>tracking</);
  });
});

describe('the release desk', () => {
  const desk = app.slice(app.indexOf('function Desk('), app.indexOf('function BuildCheck('));
  it('shows what failed before near the top', () => {
    expect(desk.indexOf('ev.memory.line')).toBeLessThan(desk.indexOf('Warnings ('));
  });
  it('says what the date beside a rule is', () => {
    expect(desk).toContain('rule read on');
  });
});

describe('the words match the code', () => {
  const d = read('docs', 'submission', 'first-pass', 'devpost.md');
  it('limits the note length claim to the two stores that have one', () => {
    expect(d).toContain('Apple and Google');
    expect(d).not.toContain('in this contest');
  });
});
