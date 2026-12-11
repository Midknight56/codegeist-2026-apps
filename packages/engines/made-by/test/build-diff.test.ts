// What changed between two builds' file lists: the new files, which of them the record does not know, and which are made with AI.
import { describe, expect, it } from 'vitest';
import { diffBuilds } from '../src/index';
import { asset, record } from './helpers';

const rec = () => ({
  ...record(),
  assets: [
    asset({ id: '1', file: 'art/hero.png', origin: 'handmade' }),
    asset({ id: '2', file: 'art/sky.png', origin: 'made-ai' }),
    asset({ id: '3', file: 'art/rock_placeholder.png', origin: 'made-ai', placeholder: true }),
    asset({ id: '4', file: 'sfx/jump.wav', origin: 'bought' }),
  ],
  builds: [
    { name: '0.1', files: ['art/hero.png', 'sfx/jump.wav'] },
    { name: '0.2', files: ['art/hero.png', 'art/sky.png', 'art/rock_placeholder.png', 'art/new_unknown.png', 'Sfx/Jump.wav'] },
  ],
});

describe('what changed between two builds', () => {
  it('lists the files that came in and went out, matching a path the way the gate does', () => {
    const d = diffBuilds(rec(), '0.1', '0.2');
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(d.added).toEqual(['art/sky.png', 'art/rock_placeholder.png', 'art/new_unknown.png']);
    expect(d.removed).toEqual([]);
  });
  it('flags the new files that the record does not know, the new files made with AI and the new placeholders', () => {
    const d = diffBuilds(rec(), '0.1', '0.2');
    if (!d.ok) throw new Error('no diff');
    expect(d.newUnrecorded).toEqual(['art/new_unknown.png']);
    expect(d.newAi.map((a) => a.file)).toEqual(['art/sky.png', 'art/rock_placeholder.png']);
    expect(d.newPlaceholders.map((a) => a.file)).toEqual(['art/rock_placeholder.png']);
  });
  it('says plainly when a build is not in the record', () => {
    const d = diffBuilds(rec(), '0.1', '9.9');
    expect(d).toEqual({ ok: false, reason: 'Build 9.9 is not in the record.' });
  });
  it('lists the files that went out of a later build', () => {
    const d = diffBuilds(rec(), '0.2', '0.1');
    if (!d.ok) throw new Error('no diff');
    expect(d.removed).toEqual(['art/sky.png', 'art/rock_placeholder.png', 'art/new_unknown.png']);
    expect(d.added).toEqual([]);
  });
});
