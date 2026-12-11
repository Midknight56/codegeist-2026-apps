// Behaviour held here: the screen says each thing once and promises only what it does.
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FirstRun, Stamp } from '../static/desk/src/App';
import { ANSWERS_ONLY, storeLine } from '../static/desk/src/model';
import * as A from '../server/rovo';
import { NOTE_LIMITS } from '@cg/engine-first-pass';

const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const none = () => {};

describe('the stamp', () => {
  it('does not say its own word twice', () => {
    const out = draw(Stamp, { send: false, headline: 'Do not send. 3 things would fail review. 2 warnings.' });
    expect(out).toContain('DO NOT SEND');
    expect(out).toContain('3 things would fail review. 2 warnings.');
    expect(out).not.toContain('Do not send.');
    expect(draw(Stamp, { send: true, headline: 'Send it. 0 blockers. 2 warnings.' })).not.toContain('Send it.');
  });
});

describe('the first screen', () => {
  it('does not ask for a file where none can be dropped', () => {
    const out = draw(FirstRun, { canAdmin: true, onSample: none, onOwn: none, busy: false, presentation: false });
    expect(out).not.toContain('Drop in the build file');
    expect(out).toContain('Build check');
  });
});

describe('a store whose rules read no build says so', () => {
  it('on its switch', () => {
    expect(storeLine('pc', 4)).toContain('answers only');
    expect(storeLine('apple', 12)).not.toContain('answers only');
  });
  it('and the list matches the rules', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'packages', 'engines', 'first-pass', 'src', 'rules.ts'), 'utf8');
    const reads = new Set<string>();
    const all = new Set<string>();
    let store = '';
    for (const line of src.split('\n')) {
      const m = /^ {2}R\('[A-Z]+\d+', '([a-z]+)'/.exec(line);
      if (m) { store = m[1]; all.add(store); }
      if (/ctx\.(ios|android|forge)/.test(line) && store) reads.add(store);
    }
    expect([...all].filter((s) => !reads.has(s)).sort()).toEqual([...ANSWERS_ONLY].sort());
  });
  it('and the agent is told', () => {
    expect(read('manifest.yml')).toContain('only the answers are checked');
  });
});

describe('tags read from words need the words to mean it', () => {
  const tags = async (text: string) => JSON.parse(await A.storeImpactForChange({} as any, { text })).tags;
  it('takes no tag from a game\'s computer player or a money account', async () => {
    expect(await tags('Make the enemy AI smarter')).toEqual([]);
    expect(await tags('Fix rounding of the account balance in the export')).toEqual([]);
  });
  it('still finds the real ones', async () => {
    expect(await tags('Add account deletion')).toContain('sign-in');
    expect(await tags('Let people create an account')).toContain('sign-in');
    expect(await tags('Add AI generated captions')).toContain('ai-content');
    expect(await tags('Add an AI chat helper')).toContain('ai-content');
  });
  it('says the words were read, not understood', async () => {
    expect(JSON.parse(await A.storeImpactForChange({} as any, { text: 'add a paywall' })).line).toContain('Read from words and code lines, so a person checks each.');
  });
});

describe('a rule read long ago is marked wherever it shows', () => {
  it('on a warning as on a blocker', () => {
    const app = read('static', 'desk', 'src', 'App.tsx');
    const warn = app.slice(app.indexOf('{warns.map('), app.indexOf('{ev.stale.length'));
    expect(warn).toContain('r.readAgain');
  });
});

describe('a finding reads title first', () => {
  const app = read('static', 'desk', 'src', 'App.tsx');
  it('on blockers and warnings', () => {
    expect(app).not.toContain('<span className="rid">{r.ruleId}</span><strong>{P(r.title)}</strong>');
    expect(app.split('<strong>{P(r.title)}</strong><span className="rid">{r.ruleId}</span>').length - 1).toBe(2);
  });
});

describe('the release note limits name the store pages they were read on', () => {
  it('Apple and Google', () => {
    expect(NOTE_LIMITS.apple).toMatchObject({ limit: 4000 });
    expect(NOTE_LIMITS.apple.source).toContain('developer.apple.com');
    expect(NOTE_LIMITS.google).toMatchObject({ limit: 500 });
    expect(NOTE_LIMITS.google.source).toContain('support.google.com');
  });
});
