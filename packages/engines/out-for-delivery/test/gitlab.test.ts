// Rule 36: GitLab issues and merge requests on gitlab.com, on saved real answers read on 9 Dec 2026 with no account.
// ASE issue 2056 was closed by merge request 4325 (merged 11 Nov 2026), held by tag 3.30.0, and ase 3.30.0 reached PyPI
// on 27 Nov 2026, with its Repository link pointing back at gitlab.com/ase/ase.
import { describe, expect, it } from 'vitest';
import { resolve, parseLink, targetKey, targetUrl, findLinks, routeView, wakeComment, type Answer, type Source } from '../src/index';
import { savedCase } from '../src/fixtures/index';

const NOW = new Date('2026-12-09T16:00:00Z');
const go = async (name: string, opts: Record<string, unknown> = {}) => {
  const c = savedCase(name);
  return resolve(c.source, parseLink(c.asked)!, { now: NOW, ...opts });
};
/** a saved real case with some answers changed; every change is named in the test */
const varied = (name: string, change: (url: string, a: Answer) => Answer): Source => {
  const c = savedCase(name);
  return { get: async (u) => change(u, await c.source.get(u)) };
};

describe('GitLab links', () => {
  it('reads an issue, a work item, a merge request, the older form and a subgroup path', () => {
    expect(parseLink('https://gitlab.com/ase/ase/-/issues/2056')).toEqual({ host: 'gitlab', project: 'ase/ase', number: 2056, mr: false });
    expect(parseLink('https://gitlab.com/ase/ase/-/work_items/2056')).toEqual({ host: 'gitlab', project: 'ase/ase', number: 2056, mr: false });
    expect(parseLink('gitlab.com/ase/ase/-/merge_requests/4325')).toEqual({ host: 'gitlab', project: 'ase/ase', number: 4325, mr: true });
    expect(parseLink('https://gitlab.com/ase/ase/issues/2056')).toEqual({ host: 'gitlab', project: 'ase/ase', number: 2056, mr: false });
    expect(parseLink('https://gitlab.com/gitlab-org/gitlab-services/design.gitlab.com/-/issues/3774')).toEqual({ host: 'gitlab', project: 'gitlab-org/gitlab-services/design.gitlab.com', number: 3774, mr: false });
  });
  it('refuses what is not an issue or a merge request', () => {
    expect(parseLink('https://gitlab.com/ase/ase')).toBeNull();
    expect(parseLink('https://gitlab.com/ase/-/issues/1')).toBeNull();
    expect(parseLink('https://gitlab.com/ase/ase/-/issues/abc')).toBeNull();
    expect(parseLink('https://gitlab.example.org/ase/ase/-/issues/1')).toBeNull();
  });
  it('an issue and a merge request of the same number are two keys, and the key ignores case', () => {
    expect(targetKey(parseLink('https://gitlab.com/ASE/ase/-/issues/7')!)).toBe('gitlab:ase/ase#7');
    expect(targetKey(parseLink('https://gitlab.com/ase/ase/-/merge_requests/7')!)).toBe('gitlab:ase/ase!7');
    expect(targetUrl(parseLink('https://gitlab.com/ase/ase/issues/7')!)).toBe('https://gitlab.com/ase/ase/-/issues/7');
  });
  it('"Blocked by" and a GitLab link in a work item wakes it', () => {
    const f = findLinks('Our export is blocked by https://gitlab.com/ase/ase/-/issues/2056. See also https://gitlab.com/ase/ase/-/merge_requests/4378');
    expect(f.map((x) => [x.key, x.wake])).toEqual([['gitlab:ase/ase#2056', true], ['gitlab:ase/ase!4378', false]]);
  });
});

describe('the four stops on GitLab (ASE)', () => {
  it('issue 2056: closed by merge request 4325, in tag 3.30.0, ase 3.30.0 on PyPI', async () => {
    const r = await go('gitlab-ase-2056');
    expect(r.stop).toBe('registry');
    expect(r.fixed).toMatchObject({ at: '2026-11-11T15:09:31.542Z', pull: 4325, commit: '93ba056edd2f98aa09952601cd66f611183b7567' });
    expect(r.released).toMatchObject({ tag: '3.30.0', at: '2026-11-27T14:18:08.000Z', url: 'https://gitlab.com/ase/ase/-/tags/3.30.0', first: true });
    expect(r.registry).toMatchObject({ system: 'pypi', name: 'ase', version: '3.30.0' });
    const v = routeView(r, { presentation: false, now: NOW });
    expect(v.source).toBe('ase/ase, issue 2056');
    expect(v.stops[1].detail).toBe('merge request 4325');
    expect(v.readLine).toMatch(/^Read from GitLab on/);
    expect(v.advice?.why).toContain('pip install ase==3.30.0');
    expect(wakeComment(r)).toMatch(/Fixed 11 Nov 2026 \(merge request 4325\)/);
  });
  it('the npm package "ase" points at another project on GitHub, so it is not taken', async () => {
    const r = await go('gitlab-ase-2056');
    expect(r.registry?.system).toBe('pypi');
  });
  it('merge request 4378: merged, and no tag holds it yet', async () => {
    const r = await go('gitlab-ase-mr-4378');
    expect(r.kind).toBe('pull');
    expect(r.stop).toBe('fixed');
    expect(r.notes.join(' ')).toMatch(/Not in a release yet/);
    const v = routeView(r, { presentation: false, now: NOW });
    expect(v.source).toBe('ase/ase, merge request 4378');
    expect(v.advice?.verdict).toBe('Not sure');
    expect(v.advice?.why.join(' ')).toMatch(/release rhythm is not read yet/); // read in historyOf (rule 57)
  });
  it('issue 2073: open, so it is at Reported, and the card does not claim a history it has not read', async () => {
    const r = await go('gitlab-ase-2073');
    expect(r.stop).toBe('reported');
    const v = routeView(r, { presentation: false, now: NOW });
    expect(v.advice?.verdict).toBe('Not sure');
    expect(v.advice?.why.join(' ')).toMatch(/history is not read yet/); // read in historyOf (rule 57)
  });
  it('a tag that marks an early version ("3.30.0b1") is not the release, unless prereleases count', async () => {
    const early = (u: string, a: Answer): Answer => {
      if (/\/refs\?type=tag/.test(u)) return { ...a, json: [{ type: 'tag', name: '3.30.0b1' }, ...a.json] };
      if (/\/repository\/tags\?/.test(u)) return { ...a, json: [{ name: '3.30.0b1', created_at: '2026-11-20T10:00:00.000Z' }, ...a.json] };
      return a;
    };
    // the early version is not on PyPI in this made up case
    const src = (): Source => { const v = varied('gitlab-ase-2056', early); return { get: async (u) => (/3\.30\.0b1\/json$/.test(u) ? { status: 404, json: null } : v.get(u)) }; };
    const t = parseLink(savedCase('gitlab-ase-2056').asked)!;
    expect((await resolve(src(), t, { now: NOW })).released?.tag).toBe('3.30.0');
    expect((await resolve(src(), t, { now: NOW, prereleases: true })).released?.tag).toBe('3.30.0b1');
  });
  it('a closed issue with no merged merge request is "Change not traced", never a guessed release', async () => {
    const none = (u: string, a: Answer): Answer => (/\/closed_by$/.test(u) ? { ...a, json: [] } : a);
    const r = await resolve(varied('gitlab-ase-2056', none), parseLink(savedCase('gitlab-ase-2056').asked)!, { now: NOW });
    expect(r.end).toBe('untraced');
    expect(r.released).toBeNull();
  });
  it('Presentation view hides GitLab and the project names', async () => {
    const v = routeView(await go('gitlab-ase-2056'), { presentation: true, now: NOW, plainName: 'a chemistry library' });
    const all = JSON.stringify(v);
    expect(all).not.toMatch(/gitlab|\base\b/i);
    expect(v.source).toBe('a chemistry library, issue 2056');
  });
});

// Rule 57: the advice reads a gitlab.com project's own history too: its releases for a merged fix waiting on a release,
// and its issues for an open issue, from the saved real answers read on 9 Dec 2026.
import { historyOf, adviceOf } from '../src/index';
describe('rule 57: advice from a GitLab project\'s history', () => {
  it('merge request 4378 (merged, no release yet): the release rhythm comes from the project\'s GitLab releases', async () => {
    const c = savedCase('gitlab-ase-mr-4378');
    const r = await go('gitlab-ase-mr-4378');
    const h = await historyOf(c.source, r, NOW);
    expect(h.rhythm).not.toBeNull();
    expect(h.rhythm!.count).toBeGreaterThanOrEqual(4);
    const a = adviceOf(r, { ...h, now: NOW })!;
    expect(a.why.join(' ')).not.toMatch(/GitHub projects only/);
    expect(a.why.join(' ')).toMatch(/releases/);
  });
  it('issue 2073 (open): the odds come from the project\'s GitLab issues of that age', async () => {
    const c = savedCase('gitlab-ase-2073');
    const r = await go('gitlab-ase-2073');
    const h = await historyOf(c.source, r, NOW);
    expect(h.odds).not.toBeNull();
    const a = adviceOf(r, { ...h, now: NOW })!;
    expect(a.why.join(' ')).not.toMatch(/GitHub projects only/);
  });
});
