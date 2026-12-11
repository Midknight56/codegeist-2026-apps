// A long list of unrecorded files is grouped by folder, so a producer sees where the gap is and not a thousand paths.
import { describe, expect, it } from 'vitest';
import { unrecordedByFolder } from '../src';

describe('unrecorded files by folder', () => {
  it('goes one level deeper when everything sits under one folder, and gives both counts', () => {
    const files = ['Resources/Audio/a.ogg', 'Resources/Audio/b.ogg', 'Resources/Audio/x/c.ogg', 'Resources/Textures/d.png', 'Resources/Textures/e.png'];
    expect(unrecordedByFolder(files, ['Resources/Audio/a.ogg', 'Resources/Audio/x/c.ogg', 'Resources/Textures/d.png'])).toEqual([
      { folder: 'Resources/Audio', unrecorded: 2, total: 3 },
      { folder: 'Resources/Textures', unrecorded: 1, total: 2 },
    ]);
  });
  it('names files that sit in no folder', () => {
    expect(unrecordedByFolder(['a.png', 'art/b.png'], ['a.png', 'art/b.png']).map((g) => g.folder)).toEqual(['(top folder)', 'art']);
  });
  it('is empty when nothing is unrecorded', () => { expect(unrecordedByFolder(['a.png'], [])).toEqual([]); });
});
