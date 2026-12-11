import { describe, it, expect } from 'vitest';
import { parseFileList, matchBuild, reconcileBuild } from '../src/index';
import { asset, record } from './helpers';

describe('file list parser', () => {
  it('handles slashes, ./ prefixes, blanks, folders, meta files and unzip -l lines', () => {
    const text = [
      './ui/menu.png', 'env\\rock_01.png', '', 'audio/', 'ui/menu.png.meta',
      '  1234  2026-12-01 10:22   sfx/hit.wav', 'Archive:  game.zip', ' Length      Date    Time    Name',
    ].join('\n');
    expect(parseFileList(text)).toEqual(['ui/menu.png', 'env/rock_01.png', 'sfx/hit.wav']);
  });
});

describe('matcher', () => {
  const assets = [
    asset({ id: '1', file: 'ui/menu.png' }),
    asset({ id: '2', file: 'Env/Rock_01.PNG' }),
    asset({ id: '3', file: 'sfx/gone.wav' }),
    asset({ id: '4' }),
  ];
  it('matches names ignoring case and reports unknown files and assets not in the build', () => {
    const m = matchBuild(assets, ['ui/menu.png', 'env/rock_01.png', 'readme.txt']);
    expect(m.matched.map((a) => a.id)).toEqual(['1', '2']);
    expect(m.unknown).toEqual(['readme.txt']);
    expect(m.absent.map((a) => a.id)).toEqual(['3']);
  });
  it('reports no known names at all', () => {
    expect(matchBuild(assets, ['x.bin', 'y.bin']).matched).toEqual([]);
  });
});

describe('reconcile', () => {
  it('marks a placeholder that was in an earlier build and is gone as removed in the new build', () => {
    const r = record({
      assets: [
        asset({ id: 'p', file: 'ui/tmp.png', origin: 'made-ai', placeholder: true }),
        asset({ id: 'q', file: 'ui/menu.png' }),
      ],
      builds: [{ name: '0.41', files: ['ui/tmp.png', 'ui/menu.png'] }],
    });
    const next = reconcileBuild(r, { name: '0.42', files: ['ui/menu.png'] });
    expect(next.assets.find((a) => a.id === 'p')?.removedInBuild).toBe('0.42');
    expect(next.assets.find((a) => a.id === 'q')?.removedInBuild).toBeUndefined();
    expect(next.builds.map((b) => b.name)).toEqual(['0.41', '0.42']);
  });
  it('leaves a placeholder alone while it is still in the list', () => {
    const r = record({ assets: [asset({ id: 'p', file: 'a.png', placeholder: true })], builds: [{ name: '0.41', files: ['a.png'] }] });
    expect(reconcileBuild(r, { name: '0.42', files: ['a.png'] }).assets[0].removedInBuild).toBeUndefined();
  });
});
