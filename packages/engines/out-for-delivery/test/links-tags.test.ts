// Rules 5, 9 (the link part) and 14 of the rule list (the numbers in docs/reports/out-for-delivery/RULES-OFF.md).
import { describe, expect, it } from 'vitest';
import { findLinks, parseLink, tagToVersion, targetKey } from '../src/index';

describe('parseLink', () => {
  it('reads GitHub issue and pull request links in every usual form', () => {
    expect(parseLink('https://github.com/mikedh/trimesh/issues/2488')).toEqual({ host: 'github', owner: 'mikedh', repo: 'trimesh', number: 2488 });
    expect(parseLink('github.com/rails/rails/pull/58875/files')).toEqual({ host: 'github', owner: 'rails', repo: 'rails', number: 58875 });
    expect(parseLink('https://github.com/libsdl-org/SDL/pull/10202#issuecomment-1')).toEqual({ host: 'github', owner: 'libsdl-org', repo: 'SDL', number: 10202 });
  });
  it('reads npm and PyPI links with a version, and short package forms', () => {
    expect(parseLink('https://www.npmjs.com/package/vite/v/8.4.0')).toEqual({ host: 'npm', name: 'vite', atLeast: '8.4.0' });
    expect(parseLink('https://www.npmjs.com/package/@vitejs/plugin-react/v/5.0.1')).toEqual({ host: 'npm', name: '@vitejs/plugin-react', atLeast: '5.0.1' });
    expect(parseLink('https://pypi.org/project/pydantic/2.14.2/')).toEqual({ host: 'pypi', name: 'pydantic', atLeast: '2.14.2' });
    expect(parseLink('npm:vite@8.4.0')).toEqual({ host: 'npm', name: 'vite', atLeast: '8.4.0' });
    expect(parseLink('pypi:trimesh@4.10.1')).toEqual({ host: 'pypi', name: 'trimesh', atLeast: '4.10.1' });
  });
  it('reads advisory ids', () => {
    expect(parseLink('https://osv.dev/vulnerability/GHSA-35jh-r3h4-6jhm')).toEqual({ host: 'osv', id: 'GHSA-35jh-r3h4-6jhm' });
    expect(parseLink('CVE-2021-23337')).toEqual({ host: 'osv', id: 'CVE-2021-23337' });
    // rule 40: a GitHub security advisory page, global or in a repository, reads as the same advisory
    expect(parseLink('https://github.com/advisories/GHSA-fmp2-7mgr-gp5h')).toEqual({ host: 'osv', id: 'GHSA-fmp2-7mgr-gp5h' });
    expect(parseLink('https://github.com/tox-dev/filelock/security/advisories/GHSA-fmp2-7mgr-gp5h')).toEqual({ host: 'osv', id: 'GHSA-fmp2-7mgr-gp5h' });
    expect(parseLink('https://github.com/advisories/not-an-id')).toBeNull();
  });
  it('gives null for anything else, never a guess', () => {
    for (const bad of ['https://github.com/rails/rails', 'https://example.com/a/b/issues/1', 'https://www.npmjs.com/package/vite', 'hello', '', 'https://github.com/a/b/issues/x'])
      expect(parseLink(bad)).toBeNull();
  });
  it('one key per upstream item, whatever form the link had', () => {
    expect(targetKey(parseLink('https://github.com/Rails/Rails/pull/58875')!)).toBe(targetKey(parseLink('github.com/rails/rails/issues/58875#x')!));
  });
});

describe('findLinks (rule 14)', () => {
  it('"blocked by" beside a link starts a tracker with a wake', () => {
    const found = findLinks('This is blocked by https://github.com/mikedh/trimesh/issues/2488 upstream.');
    expect(found).toHaveLength(1);
    expect(found[0].wake).toBe(true);
  });
  it('"see also" beside a link does not wake', () => {
    const found = findLinks('See also https://github.com/mikedh/trimesh/issues/2488 for history.');
    expect(found).toHaveLength(1);
    expect(found[0].wake).toBe(false);
  });
  it('the nearest phrase decides: "see also" after "blocked by" does not wake', () => {
    expect(findLinks('Blocked by our own release work. See also https://github.com/a/b/issues/1')[0].wake).toBe(false);
    expect(findLinks('See also our notes. Blocked by https://github.com/a/b/issues/1')[0].wake).toBe(true);
  });
  it('every wake phrase counts, on the same line only', () => {
    for (const p of ['waiting for', 'Waiting on', 'until', 'once it is fixed in', 'depends on', 'blocked on', 'needs the fix in'])
      expect(findLinks(`We are ${p} https://github.com/a/b/issues/1`)[0].wake).toBe(true);
    expect(findLinks('Blocked by our own work.\nhttps://github.com/a/b/issues/1')[0].wake).toBe(false);
  });
  it('a link after the words "is fixed" also wakes', () => {
    expect(findLinks('Ship this once https://github.com/a/b/pull/9 is released')[0].wake).toBe(true);
  });
  it('the same item twice is one tracker, waking if either mention wakes', () => {
    const found = findLinks('see also https://github.com/a/b/issues/1 and we wait for github.com/a/b/issues/1');
    expect(found).toHaveLength(1);
    expect(found[0].wake).toBe(true);
  });
  it('finds links inside Jira rich text nodes', () => {
    const adf = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Blocked by ' }, { type: 'inlineCard', attrs: { url: 'https://github.com/a/b/issues/7' } }] }] };
    const found = findLinks(adf);
    expect(found.map((f) => f.url)).toEqual(['https://github.com/a/b/issues/7']);
    expect(found[0].wake).toBe(true);
  });
});

describe('tagToVersion (rule 5)', () => {
  it('v6.0.4 is 6.0.4', () => expect(tagToVersion('v6.0.4', 'thing')).toBe('6.0.4'));
  it('a bare version is itself', () => expect(tagToVersion('4.10.1', 'trimesh')).toBe('4.10.1'));
  it('pkg@1.2.3 is 1.2.3 for pkg only', () => {
    expect(tagToVersion('create-vite@9.4.0', 'create-vite')).toBe('9.4.0');
    expect(tagToVersion('create-vite@9.4.0', 'vite')).toBeNull();
    expect(tagToVersion('@scope/pkg@1.2.3', '@scope/pkg')).toBe('1.2.3');
  });
  it('a release word or the package name in front is allowed', () => {
    expect(tagToVersion('release-3.2.10', 'SDL')).toBe('3.2.10');
    expect(tagToVersion('pydantic-v2.14.2', 'pydantic')).toBe('2.14.2');
  });
  it('no match is null, never a guess', () => {
    for (const t of ['nightly', 'latest', 'v8', 'build-2026-12-01', 'other-lib-1.0.0']) expect(tagToVersion(t, 'thing')).toBeNull();
  });
});
