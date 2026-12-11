// Behaviour held here: one real public app (not ours) is bundled in the Build check tab, with its licence and its hash,
// and the button hands it to the same reader as a dropped file.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readApk } from '@cg/engine-first-pass';
import { BuildCheck, REAL_PUBLIC_BUILD } from '../static/desk/src/App';
import { emptyState } from '../static/desk/src/model';

const dir = path.join(__dirname, '..', 'static', 'desk', 'public', 'real-builds');
const file = path.join(dir, REAL_PUBLIC_BUILD.file);

describe('the real public app in the Build check tab', () => {
  it('has the hash that the record and the F-Droid index give', () => {
    const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    expect(sha).toBe(REAL_PUBLIC_BUILD.sha256);
    const record = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'docs', 'submission', 'first-pass', 'records', 'real-build-countaway.txt'), 'utf8');
    expect(record).toContain(REAL_PUBLIC_BUILD.sha256);
    expect(record).toContain('Apache-2.0');
  });
  it('ships its licence text beside it', () => {
    expect(fs.readFileSync(path.join(dir, 'CountAway-LICENSE-Apache-2.0.txt'), 'utf8')).toContain('Apache License');
  });
  it('is read by the same reader as a dropped file, to real facts', async () => {
    const a = await readApk(new Uint8Array(fs.readFileSync(file)));
    expect(a.targetSdk).toBe(36);
  });
  it('is named on screen as a real public app, not ours', () => {
    const out = renderToStaticMarkup(React.createElement(BuildCheck, { state: { ...emptyState(), canEdit: true } as any, update: () => {}, items: [] }));
    expect(out).toContain('CountAway 1.2.7');
    expect(out).toContain('a real public app, not ours');
    expect(out).toContain('Or use a bundled file');
  });
});

describe('the rule code legend and the Android heading in the plain view', () => {
  it('says which build files each store takes, with no brand name', async () => {
    const { codeLetters, setPresentation, SN, P } = await import('../static/desk/src/model');
    setPresentation(true);
    const rows = codeLetters(['apple', 'google'], SN);
    expect(rows[0].store).toContain('.ipa');
    expect(rows[1].store).toContain('.apk');
    expect(P('Android build')).toBe('.apk and .aab build');
    setPresentation(false);
  });
});

describe('a warning is drawn in the warning colour on the Build check tab', () => {
  it('gives the class warn to a rule that only warns, and must to one that blocks', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
    const i = src.indexOf('differs.map(');
    expect(src.slice(i, i + 260)).toContain("r.level === 'WARN' ? 'warn' : 'must'");
  });
});

describe('stale answers are grouped by the work item that made them old', () => {
  it('shows one line per work item with one Answer again, and says when they count', async () => {
    const { Desk } = await import('../static/desk/src/App');
    const { sampleState, SAMPLE_VERSION_OPEN } = await import('../static/desk/src/model');
    const { SAMPLE_ITEMS, sampleAnswers } = await import('../../../packages/engines/first-pass/src/fixtures');
    const st: any = await sampleState({}, new Date().toISOString(), { app: 'first-pass', loadedAt: 'x', items: [] });
    const props: any = { items: SAMPLE_ITEMS, versions: [{ id: '1', name: SAMPLE_VERSION_OPEN, released: false }], choose: () => {}, update: () => {}, go: () => {}, onMake: () => {}, state: { ...st, answers: sampleAnswers(), settings: { ...st.settings, version: SAMPLE_VERSION_OPEN } }, pulls: [] };
    const out = renderToStaticMarkup(React.createElement(Desk, props));
    expect(out).toContain('Stale answers');
    expect(out).not.toContain('was answered before');
    expect((out.match(/Answer again/g) ?? []).length).toBeGreaterThanOrEqual(1);
    expect(out).toContain('2 stale answers do not change this stamp yet, because 3 things block it. With nothing blocking, an old answer turns it to CHECK FIRST.');
    expect(out.indexOf('do not change this stamp yet')).toBeLessThan(out.indexOf('Stale answers</h3>'));
  });
});

describe('reading the public app does not touch your release', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
  const body = src.slice(src.indexOf('const readPublic = async'), src.indexOf('const onFile = async'));
  it('keeps what it read on the screen only', () => {
    expect(body).toContain('setPublic(');
    expect(body).not.toContain('update(');
    expect(body).not.toContain('readBytes(');
  });
  it('says so beside the facts', async () => {
    const { PublicRead } = await import('../static/desk/src/App');
    const a = await readApk(new Uint8Array(fs.readFileSync(file)));
    const out = renderToStaticMarkup(React.createElement(PublicRead, { android: a }));
    expect(out).toContain('CountAway 1.2.7 is not your app. It is not added to your release and changes no stamp.');
    expect(out).toContain('com.santiagorodriguez.countaway');
  });
});

describe('each row under "What the build changes" names its build file', () => {
  it('says which of your files a row comes from', async () => {
    const { sampleState } = await import('../static/desk/src/model');
    const st: any = await sampleState({}, new Date().toISOString(), { app: 'first-pass', loadedAt: 'x', items: [] });
    const out = renderToStaticMarkup(React.createElement(BuildCheck, { state: { ...st, canEdit: true }, update: () => {}, items: [] }));
    expect(out).toContain('from pocket-garden-2.4.0.ipa');
  });
});

describe('the test record calls only a run on a real site a real run', () => {
  it('does not put the record of the bundled file under that heading', () => {
    const md = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'docs', 'submission', 'first-pass', 'TEST-RUN.md'), 'utf8');
    expect(md).not.toContain('recorded in real-build-countaway.txt');
    expect(md.split('## A real run on a real Jira site').length - 1).toBe(1);
    expect(md.split('Not done on the live site').length - 1).toBe(1);
  });
});
