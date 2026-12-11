// Behaviour held here: cards and file check.
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { evaluate, DEFAULT_SETTINGS } from '@cg/engine-support-clock';
import { Ways, SignedFor, FileResult } from '../static/desk/src/App';
import { addCands } from '../static/desk/src/model';

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', '..', '..', ...p), 'utf8');
const app = read('apps', 'support-clock', 'static', 'desk', 'src', 'App.tsx');
const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};
const item = (decision: any, daysLeft: number) => ({ component: { id: 'u-1', name: 'x', product: 'nodejs', version: '20', matters: 'normal', decision }, display: decision?.kind === 'exception' ? 'held' : daysLeft < 0 ? 'red' : 'ok', daysLeft, held: decision?.kind === 'exception' ? 'exception' : decision?.kind === 'retired' ? 'retired' : null });

describe('a card offers what fits its state', () => {
  const ways = (i: any, isAdmin = true) => draw(Ways, { item: i, isAdmin, onPick: none, onEndException: none });
  it('says "Three ways to end this" only where there is something to end', () => {
    expect(ways(item(undefined, -10))).toContain('Three ways to end this');
    expect(ways(item(undefined, 900))).not.toContain('Three ways to end this');
    expect(ways(item(undefined, 900))).toContain('Record a change');
  });
  it('lets an administrator end an exception early', () => {
    const held = item({ kind: 'exception', reason: 'r', approver: 'A', decidedAt: '2026-01-01', until: '2099-01-01' }, -10);
    expect(ways(held)).toContain('End this exception now');
    expect(ways(held, false)).not.toContain('End this exception now');
  });
});

describe('what is signed for is on the board', () => {
  const c = (id: string, extra: object = {}) => ({ id, name: id, product: 'nodejs', version: '20', matters: 'normal' as const, ...extra });
  const exc = { kind: 'exception' as const, reason: 'waiting', approver: 'Dana', decidedAt: '2026-12-01', until: '2027-01-10' };
  const product = { name: 'nodejs', label: 'Node.js', releases: [{ name: '20', label: '20', eolFrom: '2026-04-30', isEol: true }] } as any;
  it('counts what nobody signed for, and when the next signature runs out', () => {
    const items = [evaluate(c('a', { decision: exc }), product, '2026-12-15', DEFAULT_SETTINGS), evaluate(c('b'), product, '2026-12-15', DEFAULT_SETTINGS)];
    const out = draw(SignedFor, { items, open: none });
    expect(out).toContain('1 past support with nobody');
    expect(out).toContain('1 signed for');
    expect(out).toContain('10 Jan 2027');
    expect(out).toContain('Dana');
  });
});

describe('the file check on screen', () => {
  it('shows each runtime, its date and the decision held for it', () => {
    const out = draw(FileResult, { result: { line: '1 runtime read in Dockerfile. 1 past end of support, 1 of them held by an exception.', found: [{ where: 'Dockerfile line 1', product: 'nodejs', release: '20', supportEnds: '2026-04-30', past: true, exceptionUntil: '2027-01-10', exceptionReason: 'waiting', signedBy: 'Dana', signedFor: 'billing service', answer: 'Dana signed for billing service only, until 2027-01-10: "waiting".' }], unread: [] } });
    expect(out).toContain('30 Apr 2026');
    expect(out).toContain('10 Jan 2027');
    expect(out).toContain('waiting');
  });
});

describe('what was read and not added stays when more is read', () => {
  it('appends, and does not repeat the same place', () => {
    const a = { key: '1', name: 'a', proposal: { version: '1', where: 'x' } };
    const b = { key: '2', name: 'b', proposal: { version: '2', where: 'y' } };
    expect(addCands([a], [b]).map((c) => c.key)).toEqual(['1', '2']);
    expect(addCands([a], [{ ...a, key: '3' }]).map((c) => c.key)).toEqual(['1']);
  });
});

describe('the screens', () => {
  it('keep a refusal on screen when the list is read again', () => {
    expect(app).toContain('void refresh(true)');
  });
  it('date a decision with the day it is, not the day looked at', () => {
    const card = app.slice(app.indexOf('function Card('), app.indexOf('export function Candidates') > app.indexOf('function Card(') ? app.indexOf('export function Candidates') : app.length);
    expect(card).toContain('decisionDay');
  });
  it('follow the light and dark of the site', () => {
    expect(read('apps', 'support-clock', 'static', 'desk', 'src', 'styles.css')).toMatch(/html\[data-color-mode='light'\] \{/);
  });
});

describe('the words match the code', () => {
  it('counts the actions and skills there are', () => {
    const d = read('docs', 'submission', 'support-clock', 'devpost.md');
    expect(d).not.toContain('8 actions and 3 skills');
    expect(d).not.toContain('nothing else happens on its own');
  });
  it('has the starter that the help page quotes', () => {
    expect(read('apps', 'support-clock', 'manifest.yml')).toContain('Check this Dockerfile');
  });
});

describe('a project made a moment ago is in the list', () => {
  it('reads the list again after loading', () => {
    const load = app.slice(app.indexOf('const loadSample'), app.indexOf('const removeSample'));
    expect(load).toContain('loadProjects()');
  });
});
