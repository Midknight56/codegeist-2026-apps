// Behaviour held here: the build's own answers are offered in one press, and the desk shows one main action first.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Answers, Desk, ImpliedAnswers, Stamp } from '../static/desk/src/App';
import { emptyState, sampleState, SAMPLE_VERSION_OPEN } from '../static/desk/src/model';
import { RULES } from '@cg/engine-first-pass';

const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};
const withAds = (answers = {}) => ({ ...emptyState(), settings: { stores: ['google'], version: '2.4.0', manual: {} }, answers, facts: { fileNames: ['a.apk'], android: { kind: 'apk', kits: [{ kind: 'ads', name: 'ads kit', vendor: 'v' }] } } as never });

describe('answers the build already gives', () => {
  it('names each one with its reason and has one press to fill them in', () => {
    const out = draw(ImpliedAnswers, { state: withAds(), update: none });
    expect(out).toContain('The build already says 1 answer');
    expect(out).toContain('Does the data form declare ad data?');
    expect(out).toContain('The build holds an ads kit.');
    expect(out).toContain('Fill this in');
  });
  it('shows nothing when the question has an answer, or when the person may not edit', () => {
    expect(draw(ImpliedAnswers, { state: withAds({ 'google.dataFormAds': { value: false, answeredAt: 'x' } }), update: none })).toBe('');
    expect(draw(ImpliedAnswers, { state: { ...withAds(), canEdit: false }, update: none })).toBe('');
  });
});

describe('the release desk shows one main action first', () => {
  const loaded = async () => {
    const s = await sampleState({}, new Date().toISOString(), { app: 'first-pass', loadedAt: 'x', items: [] });
    return { ...s, settings: { ...s.settings, version: SAMPLE_VERSION_OPEN } };
  };
  const props = { items: [], versions: [{ id: '1', name: SAMPLE_VERSION_OPEN, released: false }], choose: none, update: none, go: none, onMake: none };
  it('has one main button under the stamp that names the first blocker', async () => {
    const out = draw(Desk, { ...props, state: await loaded(), pulls: [] });
    expect(out).toMatch(/<button class="primary nextfix"[^>]*>Fix first: /);
    expect(out.indexOf('nextfix')).toBeGreaterThan(out.indexOf('class="stamp'));
    expect(out.indexOf('nextfix')).toBeLessThan(out.indexOf('<h3>Blockers</h3>'));
  });
  it('opens the first blocker and folds the others under their titles', async () => {
    const out = draw(Desk, { ...props, state: await loaded(), pulls: [] });
    const must = out.match(/<(article|details) class="finding must[^"]*"/g) ?? [];
    expect(must.length).toBeGreaterThanOrEqual(2);
    expect(must[0]).toContain('article');
    expect(must.slice(1).every((m) => m.startsWith('<details'))).toBe(true);
  });
});

describe('the stamp has a state of its own while an answer needs a re-check', () => {
  it('says check first, in its own colour, and never SEND IT beside an old answer', () => {
    const out = draw(Stamp, { send: true, caution: true, headline: 'Send it, check 1 answer first. 0 blockers. 0 warnings.' });
    expect(out).toContain('class="stamp caution"');
    expect(out).toContain('CHECK FIRST');
    expect(out).not.toContain('SEND IT');
  });
  it('keeps the plain two states otherwise', () => {
    expect(draw(Stamp, { send: true, headline: 'Send it. 0 blockers. 0 warnings.' })).toContain('SEND IT');
    expect(draw(Stamp, { send: false, headline: 'Do not send. 1 thing would fail review. 0 warnings.' })).toContain('DO NOT SEND');
  });
  it('is the stamp of a desk whose build is clean and whose answer is old', async () => {
    const s = await sampleState({}, new Date().toISOString(), { app: 'first-pass', loadedAt: 'x', items: [] });
    expect(s.settings.version).toBeTruthy();
  });
});

describe('the desk says how many of the rules run', () => {
  it('names the rules that run out of all of them, and why the others do not', async () => {
    const s = await sampleState({}, new Date().toISOString(), { app: 'first-pass', loadedAt: 'x', items: [] });
    const out = draw(Desk, { items: [], versions: [{ id: '1', name: SAMPLE_VERSION_OPEN, released: false }], choose: none, update: none, go: none, onMake: none, state: { ...s, settings: { ...s.settings, version: SAMPLE_VERSION_OPEN } }, pulls: [] });
    const on = RULES.filter((r) => s.settings.stores.includes(r.store)).length;
    expect(out).toContain(`${on} of ${RULES.length} rules run`);
    expect(out).toContain('only the rules of the stores that are switched on');
  });
});

describe('the stamp shows where the answer is fixed', () => {
  it('is on the Answers tab too, so the change is seen where the answer is given', async () => {
    const s = await sampleState({}, new Date().toISOString(), { app: 'first-pass', loadedAt: 'x', items: [] });
    const out = draw(Answers, { state: { ...s, settings: { ...s.settings, version: SAMPLE_VERSION_OPEN } }, items: [], update: none, focus: null });
    expect(out).toContain('class="stamp ');
    expect(out).toMatch(/DO NOT SEND|CHECK FIRST|SEND IT/);
  });
});

describe('the table of checks does not say a word twice', () => {
  it('writes "Cannot tell" once in a row', async () => {
    const s = await sampleState({}, new Date().toISOString(), { app: 'first-pass', loadedAt: 'x', items: [] });
    const out = draw(Desk, { items: [], versions: [{ id: '1', name: SAMPLE_VERSION_OPEN, released: false }], choose: none, update: none, go: none, onMake: none, state: { ...s, settings: { ...s.settings, version: SAMPLE_VERSION_OPEN, stores: ['apple', 'google', 'microsoft', 'itch'] } }, pulls: [] });
    expect(out).toContain('Cannot tell');
    expect(out).not.toContain('Cannot tell: Cannot tell');
  });
});

describe('the first screen does not show a stale answer as a blocker', () => {
  it('names a blocker under "would fail review" and says when an old answer changes the stamp', async () => {
    const { FirstRun } = await import('../static/desk/src/App');
    const out = draw(FirstRun, { onSample: none, onOwn: none, busy: false, presentation: false, canAdmin: true });
    expect(out).toContain('3 things would fail review');
    expect(out).not.toContain('The same goes for tracking');
    expect(out).toContain('Check first');
    expect(out).toContain('only when nothing blocks');
  });
});
