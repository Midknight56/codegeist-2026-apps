// Behaviour held here: per version and sign off.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { emptyState, fromServer, pickVersion, signOff } from '../static/desk/src/model';

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
const part = (from: string, to: string) => app.slice(app.indexOf(from), app.indexOf(to));

describe('build facts and notes belong to a version', () => {
  const raw = { settings: { stores: ['apple'], version: '2.4.0', manual: {} }, notes: { byVersion: { '2.4.0': 'a', '2.5.0': 'b' } }, facts: { byVersion: { '2.5.0': { fileNames: ['x.apk'] } } } };
  it('shows those of the version on screen, and others when the version changes', () => {
    const s = fromServer(raw);
    expect(s.notes).toBe('a');
    expect(s.facts.fileNames).toEqual([]);
    const next = pickVersion(s, '2.5.0');
    expect(next.notes).toBe('b');
    expect(next.facts.fileNames).toEqual(['x.apk']);
    expect(pickVersion(next, '2.4.0').notes).toBe('a');
  });
  it('still reads what was stored before versions were kept apart', () => {
    expect(fromServer({ settings: raw.settings, notes: 'plain', facts: { fileNames: ['y.ipa'] } }).notes).toBe('plain');
  });
});

describe('a sign off a lead can paste', () => {
  it('says the version, the stores, the stamp and each blocker and warning', () => {
    const state = emptyState();
    state.settings.version = '2.4.0';
    const text = signOff(state, { verdict: { send: false, headline: 'Do not send. 1 thing would fail review. 1 warning.' }, results: [{ ruleId: 'A5', level: 'MUST', blocks: true, status: 'fail', message: 'The camera text is a default.' }, { ruleId: 'A8', level: 'WARN', status: 'fail', message: 'No block control.' }] } as never, '2026-12-08');
    expect(text).toContain('First Pass, version 2.4.0, 2026-12-08');
    expect(text).toContain('Do not send.');
    expect(text).toContain('Blocker A5: The camera text is a default.');
    expect(text).toContain('Warning A8: No block control.');
  });
});

describe('the screens', () => {
  it('offers to link the fix of a rejection and to delete one', () => {
    const r = part('function Rejections(', 'function Notes(');
    expect(r).toContain('Work item that fixed it');
    expect(r).toContain('Delete');
  });
  it('can clear the build that was read, and shows every rule the build changed', () => {
    const b = part('function BuildCheck(', 'function Facts(');
    expect(b).toContain('Clear this build');
    expect(b).not.toContain("['A1', 'A4', 'A6', 'G3', 'A10']");
  });
  it('shows only the manual checks of the stores that are on, and says a tick changes no stamp', () => {
    const d = part('function Desk(', 'function BuildCheck(');
    expect(d).toContain('manualChecksFor(');
    expect(d).toContain('does not change the stamp');
    expect(d).toContain('Copy the sign off');
  });
  it('links work items, pull requests and deployments', () => {
    expect(part('function FromGraph(', 'function Link(')).toContain('<Link');
  });
  it('keeps the view switch in this browser, not for the whole project', () => {
    expect(app).toContain('rememberView(');
  });
});
