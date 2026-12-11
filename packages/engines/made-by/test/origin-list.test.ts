// A list of files with an origin beside each, as an attribution file exported to a table gives it, is read in one go.
import { describe, expect, it } from 'vitest';
import { parseOriginList } from '../src';

describe('a list of files with their origins', () => {
  it('reads path and origin separated by a comma, a tab or a colon, and a path alone', () => {
    const r = parseOriginList('art/hero.png,handmade\nsfx/jump.wav\tbought\nart/sky.png: made-ai\nmusic/theme.ogg\n');
    expect(r.items).toEqual([
      { file: 'art/hero.png', origin: 'handmade' },
      { file: 'sfx/jump.wav', origin: 'bought' },
      { file: 'art/sky.png', origin: 'made-ai' },
      { file: 'music/theme.ogg' },
    ]);
    expect(r.problems).toEqual([]);
  });
  it('reads a JSON object of path to origin and a JSON list of objects', () => {
    expect(parseOriginList('{"art/a.png":"handmade","art/b.png":"edited-ai"}').items).toEqual([{ file: 'art/a.png', origin: 'handmade' }, { file: 'art/b.png', origin: 'edited-ai' }]);
    expect(parseOriginList('[{"file":"x/a.png","origin":"bought"},{"path":"x/b.png"}]').items).toEqual([{ file: 'x/a.png', origin: 'bought' }, { file: 'x/b.png' }]);
  });
  it('says which line names an origin the app does not know, and keeps the path with no origin', () => {
    const r = parseOriginList('art/a.png,hand drawn\nart/b.png,handmade');
    expect(r.items).toEqual([{ file: 'art/a.png' }, { file: 'art/b.png', origin: 'handmade' }]);
    expect(r.problems).toEqual(['Line 1: "hand drawn" is not an origin. Use handmade, bought, edited-ai, made-ai or algorithm. The file was kept with no origin.']);
  });
  it('does not take an origin word that stands for placeholder, which is a mark and not an origin', () => {
    expect(parseOriginList('art/a.png,placeholder').problems.length).toBe(1);
  });
  it('drops folders and meta files like the build list does, and counts a path once', () => {
    expect(parseOriginList('art/\nart/a.png.meta,handmade\nart/a.png,handmade\nart/a.png,bought').items).toEqual([{ file: 'art/a.png', origin: 'handmade' }]);
  });
});
