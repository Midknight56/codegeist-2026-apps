// Behaviour held here: long lists and words.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { approve, RULE_INFO, type Check } from '@cg/engine-before-install';
import { P, ownProject, setPresentation } from '../static/desk/src/model';
import { listStore } from '../server/store';

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
const part = (from: string, to: string) => app.slice(app.indexOf(from), app.indexOf(to));

describe('words', () => {
  it('names a finding with no line without doubled brackets', () => {
    const c = { name: 'p', version: '1.0.0', fingerprint: 'f', findings: [{ id: 'M1|x', rule: 'M1', severity: 'finding', file: '(registry record)', line: 0, text: 't', isNew: true }], counts: {}, verdict: { level: 'found', words: '' } } as unknown as Check;
    const r = approve(c, {}, 'A', '2026-12-08');
    expect(r.ok).toBe(false);
    expect((r as { refusal: string }).refusal).toContain('Missing for M1 (registry record)');
    expect((r as { refusal: string }).refusal).not.toContain('((');
  });
  it('gives every rule a source a reader can follow, with no working note of ours', () => {
    for (const [id, info] of Object.entries(RULE_INFO)) expect(info.source, id).not.toMatch(/plan \d|Gatekeeper|our plan/i);
  });
  it('keeps the space when a source is put in plain words', () => {
    setPresentation(true);
    expect(P(RULE_INFO.M1.source)).toMatch(/^A government alert \(/);
    setPresentation(false);
  });
});

describe('long lists are kept in pieces that fit the store', () => {
  const memory = () => {
    const m = new Map<string, unknown>();
    return { m, kv: { get: async (k: string) => m.get(k), set: async (k: string, v: unknown) => { m.set(k, structuredClone(v)); }, delete: async (k: string) => { m.delete(k); } } };
  };
  const row = (i: number) => ({ id: i, reason: 'r'.repeat(2000) });
  it('reads back every row, with no value over the limit, and tidies up when it shrinks', async () => {
    const { m, kv } = memory();
    const store = listStore(kv);
    const many = Array.from({ length: 300 }, (_, i) => row(i));
    await store.write('bi:approvals', many);
    expect(await store.read('bi:approvals')).toEqual(many);
    for (const v of m.values()) expect(JSON.stringify(v).length).toBeLessThan(200_000);
    expect(m.size).toBeGreaterThan(3);
    await store.write('bi:approvals', many.slice(0, 2));
    expect(await store.read('bi:approvals')).toEqual(many.slice(0, 2));
    expect([...m.keys()]).toEqual(['bi:approvals']);
    await store.write('bi:approvals', []);
    expect(m.size).toBe(0);
  });
});

describe('the screens', () => {
  it('shows the saved reasons and the work item, on the list and on the checked version', () => {
    expect(part('function Approved(', 'function Lockfile(')).toContain('<Reasons');
    expect(part('<h3 id="approval">Approval</h3>', 'function Approved(')).toContain('<Reasons');
  });
  it('shows a refusal with its reason', () => {
    expect(part('<h3 id="approval">Approval</h3>', 'function Approved(')).toContain('Refused by');
  });
  it('lets a request be opened from the screen', () => {
    expect(app).toContain('Open a request for this version');
  });
  it('takes a dropped file and never mixes two results', () => {
    const lock = part('function Lockfile(', 'function Names(');
    expect(lock).toContain('onDrop=');
    expect(lock).toContain('onDragOver=');
    expect(lock).toMatch(/const onFile = async[\s\S]{0,80}setReport\(null\); setAllow\(null\);/);
  });
  it('says when the lines were copied', () => {
    expect(part('function Approved(', 'function Lockfile(')).toContain('Copied');
  });
  it('keeps the filming switch off the first screen', () => {
    expect(part('function FirstRun(', 'function Requests(')).not.toContain('Presentation view');
  });
});

describe('seen in our own pictures', () => {
  it('never capitalises a package name that stands first in a cell', () => {
    setPresentation(true);
    expect(P('left-pad')).toBe('garden-dates');
    setPresentation(false);
  });
  it('gives links a colour of the look that can be read on the dark screen', () => {
    const css = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'styles.css'), 'utf8');
    expect(css).toContain('a, a:visited { color: var(--yellow); }');
  });
});

describe('the project for requests is never another app\'s', () => {
  it('preselects only the project Before Install made, else nothing', () => {
    expect(ownProject([{ key: 'FPDEMO' }, { key: 'BIDEMO' }])).toBe('BIDEMO');
    expect(ownProject([{ key: 'SCDEMO' }])).toBe('');
    const first = part('function FirstRun(', 'function Requests(');
    expect(first).toContain('Choose a project');
    expect(first).not.toContain('setKey(projects[0].key)');
    expect(first).toContain('{!ownProject(projects) && isAdmin !== false && <NoProject');
  });
});
