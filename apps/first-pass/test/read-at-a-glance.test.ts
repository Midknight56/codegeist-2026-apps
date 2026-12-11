// Long screens are folded to what needs a look: answers by store with a count, a build as one line with its lists folded,
// release notes line by line, and a first screen that shows what the app says.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { QUESTIONS } from '@cg/engine-first-pass';
import { Answers, AndroidFacts, FirstRun, NoteRows } from '../static/desk/src/App';
import { emptyState } from '../static/desk/src/model';

const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};

describe('the answer sheets', () => {
  const state = emptyState();
  for (const q of QUESTIONS.filter((x) => x.store === 'apple')) state.answers[q.id] = { value: q.kind === 'list' ? ['a'] : q.kind === 'number' ? 1 : q.kind === 'bool' ? true : 'x', answeredAt: '2026-12-01T00:00:00Z', version: '1' };
  const out = draw(Answers, { state, items: [], update: none, focus: null });
  const apple = QUESTIONS.filter((q) => q.store === 'apple').length;
  const google = QUESTIONS.filter((q) => q.store === 'google').length;
  it('say how far along you are', () => {
    expect(out).toContain(`${apple} of ${apple + google} answered`);
    expect(out).toContain('<progress');
  });
  it('fold a store with nothing to do and open one that waits', () => {
    const stores = out.split('<details').slice(1);
    expect(stores).toHaveLength(2);
    expect(stores[0].slice(0, 60)).not.toContain('open=""');
    expect(stores[1].slice(0, 60)).toContain('open=""');
  });
});

describe('a build that was read', () => {
  const android = { kind: 'apk', size: 1, permissions: ['android.permission.INTERNET', 'android.permission.CAMERA'], abis: ['arm64-v8a'], libs: [], dexFiles: [{ name: 'classes.dex', methods: 100 }], kits: [{ kind: 'ads', name: 'ads kit', vendor: 'An ads kit' }], notRead: [], packageName: 'a.b', versionName: '2.0', versionCode: 3, targetSdk: 35 };
  const out = draw(AndroidFacts, { android });
  it('says itself in one line', () => {
    expect(out).toContain('a.b 2.0: target level 35, 2 permissions, 1 kit.');
  });
  it('folds the long list, in short names', () => {
    expect(out).toContain('<summary>2 permissions</summary>');
    expect(out).toContain('INTERNET, CAMERA');
    expect(out).not.toContain('android.permission.');
  });
});

describe('release notes', () => {
  const items = [{ key: 'PG-1', summary: 's', versions: ['2.0'], done: true }] as any;
  const out = draw(NoteRows, { text: 'Faster start PG-1\nNicer water', items, version: '2.0' });
  it('shows what passes as well as what does not', () => {
    expect(out).toContain('Faster start PG-1');
    expect(out).toContain('PG-1 is Done and in 2.0.');
    expect(out).toContain('No work item is named on this line.');
  });
});

describe('the first screen', () => {
  const out = draw(FirstRun, { canAdmin: true, onSample: none, onOwn: none, busy: false, presentation: false });
  it('shows what the answer looks like', () => {
    expect(out).toContain('DO NOT SEND');
    expect(out).toContain('the camera text is a default');
  });
});
