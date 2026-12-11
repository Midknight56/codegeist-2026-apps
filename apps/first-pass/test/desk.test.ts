// Behaviour held here: desk.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildVersionNotice, choiceLabel, emptyState, fixTarget, linkedLine } from '../static/desk/src/model';

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
const part = (from: string, to: string) => app.slice(app.indexOf(from), app.indexOf(to));

describe('"Fix it" lands on the question or the build check that the rule needs', () => {
  it('opens the first question of the rule that has no answer', () => {
    const t = fixTarget('A1', {}, []);
    expect(t).toEqual({ tab: 'answers', question: 'apple.hasLogin' });
    expect(fixTarget('A1', { 'apple.hasLogin': { value: true, answeredAt: 'x' } }, [])).toEqual({ tab: 'answers', question: 'apple.demoLogin' });
  });
  it('prefers a stale answer over a fresh one', () => {
    const answers = { 'apple.hasLogin': { value: true, answeredAt: 'x' }, 'apple.demoLogin': { value: true, answeredAt: 'x' } };
    expect(fixTarget('A1', answers, ['apple.demoLogin'])).toEqual({ tab: 'answers', question: 'apple.demoLogin' });
  });
  it('goes to the build check for a rule that asks nothing', () => {
    expect(fixTarget('no-such-rule', {}, [])).toEqual({ tab: 'build' });
  });
});

describe('words', () => {
  it('the graph line counts one and many', () => {
    expect(linkedLine(12, 1, '2.4.0')).toBe('12 work items of 2.4.0 looked at. 1 has linked work.');
    expect(linkedLine(1, 0, '2.4.0')).toBe('1 work item of 2.4.0 looked at. None has linked work.');
    expect(linkedLine(12, 3, '2.4.0')).toBe('12 work items of 2.4.0 looked at. 3 have linked work.');
  });
  it('choices read as words, not as stored values', () => {
    expect(choiceLabel('google.formFactor', 'wear')).toBe('Watch');
    expect(choiceLabel('google.formFactor', 'auto')).toBe('Car');
    expect(choiceLabel('apple.userContent', 'private')).toBe('Yes, but only to people they chose');
    expect(choiceLabel('itch.projectType', 'game')).toBe('Game');
    expect(choiceLabel('amazon.fireOs', '14')).toBe('14');
  });
  it('says when the build that was read belongs to another version', () => {
    const state = emptyState();
    state.settings.version = '2.4.0';
    expect(buildVersionNotice(state)).toBeNull();
    state.facts = { fileNames: ['a.apk'], android: { versionName: '2.3.0' } } as never;
    expect(buildVersionNotice(state)).toBe('The build you checked says 2.3.0. You are looking at version 2.4.0.');
    state.facts = { fileNames: ['a.ipa'], ios: { version: '2.4.0' } } as never;
    expect(buildVersionNotice(state)).toBeNull();
  });
});

describe('what the screen promises', () => {
  it('shows the date each rule was read, as Settings says it does', () => {
    expect(part('function Desk(', 'function BuildCheck(')).toContain('readAt');
  });
  it('does not write a made up author on an answer', () => {
    expect(app).not.toContain("by: 'you'");
  });
  it('reads app bundles', () => {
    expect(app).not.toContain('Bundles are not read yet');
  });
  it('keeps the filming switch off the first screen', () => {
    expect(part('function FirstRun(', 'function Stamp(')).not.toContain('Presentation view');
    expect(part('function Settings(', 'function FromGraph(')).toContain('Presentation view');
  });
  it('starts the graph card again for another version', () => {
    expect(app).toMatch(/<FromGraph key=\{state\.settings\.version\}/);
  });
});
