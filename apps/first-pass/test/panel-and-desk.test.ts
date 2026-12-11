// Behaviour held here: panel and desk.
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PanelView, listChanged } from '../static/desk/src/App';
import { emptyState, panelFacts } from '../static/desk/src/model';

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', '..', '..', ...p), 'utf8');
const app = read('apps', 'first-pass', 'static', 'desk', 'src', 'App.tsx');
const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};
const used = () => { const s = emptyState(); return { ...s, canEdit: true, answers: { 'apple.hasLogin': { value: false, answeredAt: '2026-12-01', by: 'a', version: '1.0.0' } } }; };
const tagged = { key: 'FP-9', summary: 'ads', tags: ['ads'], done: false, version: '', versions: [] };

describe('the panel on a work item', () => {
  it('says that a project is not set up, and gives no verdict there', () => {
    const f = panelFacts(emptyState(), [{ ...tagged, version: '1.0.0', versions: ['1.0.0'] }], 'FP-9')!;
    expect(f.setUp).toBe(false);
    expect(f.releases).toEqual([]);
  });
  it('knows a tagged work item that has no fix version yet', () => {
    const f = panelFacts(used(), [], 'FP-9', tagged)!;
    expect(f.tags).toEqual(['ads']);
    expect(f.questions.length).toBeGreaterThan(0);
  });
  it('draws a stamp, the tags as switches and a way to the release desk', () => {
    const out = draw(PanelView, { facts: { setUp: true, releases: [{ version: '2.4.0', headline: 'Do not send. 3 things would fail review.', send: false }], tags: ['ads'], questions: ['Does the data form declare ad data?'], done: false }, canEdit: true, onTag: none, onOpen: none });
    expect(out).toContain('DO NOT SEND');
    expect(out).toMatch(/aria-pressed="true"[^>]*>✓ ads</);
    expect(out).toContain('Open the release desk');
  });
});

describe('leaving a list answer untouched changes nothing', () => {
  it('compares before saving', () => {
    expect(listChanged(['a', 'b'], 'a\nb')).toBe(false);
    expect(listChanged(undefined, '')).toBe(false);
    expect(listChanged(['a'], 'a\nc')).toBe(true);
  });
});

describe('the release desk', () => {
  const desk = app.slice(app.indexOf('function Desk('), app.indexOf('function BuildCheck('));
  it('gives a warning the same two ways out as a blocker', () => {
    const warn = desk.slice(desk.indexOf('{warns.map('), desk.indexOf('{ev.stale.length'));
    expect(warn).toContain('Read the rule');
    expect(warn).toContain('Fix it');
  });
  it('links the work items it names', () => {
    expect(desk).toContain('<Link to={`/browse/${s.key}`}');
    expect(desk).toContain('<Link to={`/browse/${b.fixItem}`}');
  });
});

describe('what a reader may not do is not offered', () => {
  it('reads no build for them', () => {
    const build = app.slice(app.indexOf('function BuildCheck('), app.indexOf('function Facts('));
    expect(build).toContain('if (!state.canEdit)');
  });
  it('offers loading and removing only to an administrator', () => {
    expect(app).toMatch(/disabled=\{busy \|\| !canAdmin\} onClick=\{onSample\}/);
    expect(app).toContain('disabled={busy || !state.canAdmin} onClick={() => setSure(true)}');
  });
});

describe('the words match the code', () => {
  it('names the chat picture', () => {
    expect(read('docs', 'submission', 'first-pass', 'devpost.md')).toContain('20-rovo-chat');
  });
});

describe('a finished work item lists only the answers it made old', () => {
  const at = (answeredAt: string) => ({ value: true, answeredAt, by: 'a', version: '2.4.0' });
  const state = (ad: string, safety: string) => ({ ...emptyState(), canEdit: true, answers: { 'google.dataFormAds': at(ad), 'google.dataFormAnswered': at(safety) } });
  const finished = { key: 'FP-3', summary: 'ads', tags: ['ads'], done: true, resolvedAt: '2026-12-05T10:00:00Z', version: '2.4.0', versions: ['2.4.0'] };
  const words = (f: ReturnType<typeof panelFacts>) => draw(PanelView, { facts: f, canEdit: true, onTag: none, onOpen: none });
  it('asks again only what was answered before it was finished', () => {
    const f = panelFacts(state('2026-12-01', '2026-12-08'), [], 'FP-3', finished)!;
    expect(f.questions).toHaveLength(1);
    expect(f.questions[0]).toMatch(/ad data/i);
    expect(words(f)).toContain('This work item is done, so these store answers are asked again:');
  });
  it('says nothing waits when every answer was given since', () => {
    const f = panelFacts(state('2026-12-08', '2026-12-08'), [], 'FP-3', finished)!;
    expect(f.questions).toEqual([]);
    expect(words(f)).toContain('This work item is done. No store answer is waiting to be given again because of it.');
    expect(words(f)).not.toContain('asked again:');
  });
  it('still lists what the tag touches before the work is done', () => {
    const f = panelFacts(state('2026-12-08', '2026-12-08'), [], 'FP-3', { ...finished, done: false, resolvedAt: undefined })!;
    expect(f.questions.length).toBeGreaterThan(1);
    expect(words(f)).toContain('When it is done, these store answers are asked again:');
  });
  it('reads the day the work item on the panel was finished', () => {
    const server = read('apps', 'first-pass', 'src', 'index.js');
    const block = server.slice(server.indexOf("define('getIssueItem'"), server.indexOf("define('setTag'"));
    expect(block).toContain('fields=summary,labels,status,fixVersions,resolutiondate');
    expect(block).toContain('resolvedAt: i.fields.resolutiondate ? new Date(i.fields.resolutiondate).toISOString() : undefined');
  });
});
