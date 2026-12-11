// Behaviour held here: a build step can read a build on its own machine and hand over only its facts, as a file the desk accepts.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readApk, readIpa } from '@cg/engine-first-pass';
import { apkWithAds, ipaWithFaults } from '../../../packages/engines/first-pass/src/fixtures';
import { factsFileText, factsFromFile } from '../static/desk/src/model';

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');

describe('the facts file a build step writes', () => {
  it('goes from a build to a file and back to the same facts', async () => {
    const android = await readApk(apkWithAds());
    const text = factsFileText('app-release.apk', { android });
    const back = factsFromFile(text);
    expect(back.ok).toBe(true);
    if (back.ok) { expect(back.name).toBe('app-release.apk'); expect(back.facts.android).toEqual(JSON.parse(JSON.stringify(android))); }
  });
  it('holds an iPhone build too', async () => {
    const ios = await readIpa(ipaWithFaults());
    const back = factsFromFile(factsFileText('app.ipa', { ios }));
    expect(back.ok && back.facts.ios?.kind).toBe('ipa');
  });
  it('refuses a file that is not one, in words', () => {
    expect(factsFromFile('not json')).toEqual({ ok: false, why: 'This file is not a facts file written by the First Pass build step: it is not JSON.' });
    expect(factsFromFile('{"a":1}')).toEqual({ ok: false, why: 'This file is not a facts file written by the First Pass build step.' });
    expect(factsFromFile(JSON.stringify({ format: 'first-pass-facts', version: 1, name: 'x.apk' }))).toEqual({ ok: false, why: 'This facts file holds no build.' });
    expect(factsFromFile(JSON.stringify({ format: 'first-pass-facts', version: 1, name: 'x.apk', android: { kind: 'ipa' } })).ok).toBe(false);
  });
});

describe('the desk takes it', () => {
  it('accepts a .json file by drop or by choice, and says so', () => {
    expect(app).toContain('accept=".ipa,.apk,.aab,.yml,.yaml,.json"');
    expect(app).toContain('factsFromFile(');
    expect(app).toContain('the facts file a build step wrote');
  });
  it('has a build step to copy, which runs the script that is built', () => {
    const y = fs.readFileSync(path.join(__dirname, '..', 'templates', 'first-pass-build-step.yml'), 'utf8');
    expect(y).toContain('read-build.mjs');
    expect(fs.existsSync(path.join(__dirname, '..', 'tools', 'read-build.mjs'))).toBe(true);
  });
});
