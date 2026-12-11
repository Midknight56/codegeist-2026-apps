// Rules 1 to 10, 19 and 21 of the rule list, on saved real answers (src/fixtures/saved, each with its read date).
import { describe, expect, it } from 'vitest';
import { resolve, parseLink, tagToVersion, withEtags, slim, ReadError, type Answer, type Source } from '../src/index';
import { savedCase } from '../src/fixtures/index';
import { installLine } from '../src/words';
import { goVersion } from '../src/registry';

const NOW = new Date('2026-12-08T18:00:00Z');
const go = async (name: string, opts: Record<string, unknown> = {}, prev?: any) => {
  const c = savedCase(name);
  return resolve(c.source, parseLink(c.asked)!, { now: NOW, ...opts }, prev);
};
/** a saved real case with some answers changed; every change is named in the test */
const varied = (name: string, change: (url: string, a: Answer) => Answer): Source => {
  const c = savedCase(name);
  return { get: async (u) => change(u, await c.source.get(u)) };
};

describe('no proof, no claim', () => {
  it('a check that stops at its compare limit does not say "not in a release yet" (rails 58875, limit 1)', async () => {
    const all = await go('rails-58875');
    expect(all.notes.join(' ')).toMatch(/Not in a release yet/);
    const r = await go('rails-58875', { maxCompares: 1 });
    expect(r.stop).toBe('fixed');
    expect(r.notes.join(' ')).not.toMatch(/Not in a release yet/);
    expect(r.notes.join(' ')).toMatch(/not in the 1 release checked so far/i);
  });
});

describe('rule 69: a release list GitHub cannot send in time is read in smaller pages', () => {
  it('aiohttp 13830: the 100 and 30 release pages answer 504 (seen live from Forge on 9 Dec 2026), the 10 release pages carry the same releases', async () => {
    const c = savedCase('aiohttp-13830');
    const big = 'https://api.github.com/repos/aio-libs/aiohttp/releases?per_page=100&page=1';
    const full = ((await c.source.get(big)).json ?? []) as any[];
    const src: Source = { get: async (u) => {
      if (u === big || /releases\?per_page=30&/.test(u)) return { status: 504, json: { message: "We couldn't respond to your request in time." } };
      const m = /releases\?per_page=10&page=(\d+)$/.exec(u);
      if (m) { const k = Number(m[1]); return { status: 200, json: full.slice((k - 1) * 10, k * 10) }; }
      return c.source.get(u);
    } };
    const r = await resolve(src, parseLink(c.asked)!, { now: NOW });
    const plain = await go('aiohttp-13830');
    expect(r.stop).toBe(plain.stop);
    expect(r.released?.tag).toBe(plain.released?.tag);
    expect(r.registry?.version).toBe(plain.registry?.version);
  });
});

describe('the four stops on real projects', () => {
  it('an issue closed by a commit: reported, fixed, released, on the registry (trimesh 2488)', async () => {
    const r = await go('trimesh-2488');
    expect(r.kind).toBe('issue');
    expect(r.stop).toBe('registry');
    expect(r.end).toBeNull();
    expect(r.fixed?.how).toBe('commit');
    expect(r.fixed?.commit?.startsWith('ef164d5f72')).toBe(true);
    expect(r.released?.tag).toBe('4.10.1');
    expect(r.registry).toMatchObject({ system: 'pypi', name: 'trimesh', version: '4.10.1' });
    expect(r.registry?.at).toBeTruthy();
  });

  it('an issue closed by a merged pull request follows the pull request (pydantic 13993)', async () => {
    const r = await go('pydantic-13993');
    expect(r.fixed).toMatchObject({ how: 'pull', pull: 13997 });
    expect(r.stop).toBe('registry');
    expect(r.registry?.system).toBe('pypi');
    expect(r.registry?.version).toBe(tagToVersion(r.released!.tag, 'pydantic'));
  });

  it('a fix copied to a release branch is found by the release notes that name it (pydantic 13997 in v2.14.2)', async () => {
    const r = await go('pydantic-13993');
    // the patch releases are made on another branch: ancestry says "diverged" for every one of them
    expect(r.released).toMatchObject({ tag: 'v2.14.2', how: 'notes' });
    expect(r.notes.join(' ')).toMatch(/notes of v2\.14\.2 name pull request 13997/);
    // a later check that reuses the release keeps saying how it is known
    const again = await go('pydantic-13993', {}, r);
    expect(again.notes.join(' ')).toMatch(/notes of v2\.14\.2 name pull request 13997/);
  });

  it('the headline case: a fix merged on the 4.0 master and copied to the 3.14 line reaches the registry (aiohttp 13830 in v3.14.4)', async () => {
    const r = await go('aiohttp-13830');
    expect(r.stop).toBe('registry');
    // master is 4.0.0a2.dev0 with no release; the copy shipped in 3.14.4, found through its release notes
    expect(r.released).toMatchObject({ tag: 'v3.14.4', how: 'notes' });
    expect(r.registry).toMatchObject({ name: 'aiohttp', version: '3.14.4' });
    expect(r.notes.join(' ')).toMatch(/notes of v3\.14\.4 name pull request 13830/);
  });
  it('when the release list is too long to read back to the fix, the release is not called the first (next.js, 2017)', async () => {
    const r = await go('nextjs-moved');
    expect(r.stop).toBe('released');
    expect(r.released?.first).toBe(false);
    expect(r.notes.join(' ')).toMatch(/older release may hold it too/);
  });

  it('rule 3: the release named is the first that holds the change, not the newest (SDL 10202)', async () => {
    const c = savedCase('sdl-10202');
    const r = await go('sdl-10202');
    expect(r.kind).toBe('pull');
    expect(r.stop).toBe('released');
    const newest = c.releases()[0];
    expect(r.released!.tag).not.toBe(newest.tag_name);
    // every full release between the merge and the one named was asked and does not hold it
    const between = c.releases().filter((x: any) => !x.draft && !x.prerelease && x.published_at >= r.fixed!.at && x.published_at < r.released!.at);
    for (const x of between) expect(r.notHeldBy).toContain(x.tag_name);
  });

  it('rule 5 end: no package on a registry for the project: "registry not checked", never a guess (SDL)', async () => {
    const r = await go('sdl-10202');
    expect(r.registry).toBeNull();
    expect(r.registryNote).toMatch(/registry not checked/i);
  });

  it('rule 2: merged with no release that holds it is Fixed, never Released (rails 58875)', async () => {
    const r = await go('rails-58875');
    expect(r.stop).toBe('fixed');
    expect(r.released).toBeNull();
    expect(r.notes.join(' ')).toMatch(/not in a release yet/i);
  });

  it('a second check asks only about releases it has not asked about before', async () => {
    const c = savedCase('rails-58875');
    const first = await resolve(c.source, parseLink(c.asked)!, { now: NOW });
    const asked: string[] = [];
    const spy: Source = { get: async (u) => { asked.push(u); return c.source.get(u); } };
    await resolve(spy, parseLink(c.asked)!, { now: NOW }, first);
    expect(asked.filter((u) => u.includes('/compare/'))).toEqual([]);
  });

  it('rule 4: a prerelease does not count unless asked for (vite 24146)', async () => {
    const plain = await go('vite-24146');
    expect(plain.released?.prerelease).toBe(false);
    expect(plain.released?.tag).toBe('v8.4.0');
    expect(plain.registry).toMatchObject({ system: 'npm', name: 'vite', version: '8.4.0' });
    const pre = await go('vite-24146', { prereleases: true });
    expect(pre.released?.prerelease).toBe(true);
    expect(pre.released!.at < plain.released!.at).toBe(true);
  });
});

describe('Go, Rust and Java projects reach the registry stop (saved real answers, read 8 Dec 2026)', () => {
  it('a Go module named by the go.mod of the project: cobra 2228 is in v1.9.0 on the Go module index', async () => {
    const r = await go('cobra-2228');
    expect(r.stop).toBe('registry');
    expect(r.released?.tag).toBe('v1.9.0');
    expect(r.registry).toMatchObject({ system: 'go', name: 'github.com/spf13/cobra', version: 'v1.9.0', url: 'https://pkg.go.dev/github.com/spf13/cobra@v1.9.0' });
    expect(r.registry?.at).toBeTruthy();
    expect(installLine(r)).toBe('go get github.com/spf13/cobra@v1.9.0');
  });
  it('a crate whose own metadata links back to the project: clap 6454 is in clap 4.6.5 on crates.io', async () => {
    const r = await go('clap-6454');
    expect(r.stop).toBe('registry');
    expect(r.registry).toMatchObject({ system: 'cargo', name: 'clap', version: '4.6.5', url: 'https://crates.io/crates/clap/4.6.5' });
    expect(installLine(r)).toBe('cargo add clap@4.6.5');
  });
  it('rule 68: a Maven project whose plain artifact stopped long ago is read through an artifact that has the release (kroxylicious 5289, read 9 Dec 2026)', async () => {
    const r = await go('kroxylicious-5289', { now: new Date('2026-12-09T19:00:00Z') });
    expect(r.stop).toBe('registry');
    expect(r.registry).toMatchObject({ system: 'maven', name: 'io.kroxylicious:kroxylicious-bom', version: '0.26.0' });
  });
  it('a Maven artifact listed as built from the project: mockito 3819 is in org.mockito:mockito-core 5.24.0', async () => {
    const r = await go('mockito-3819');
    expect(r.stop).toBe('registry');
    expect(r.registry).toMatchObject({ system: 'maven', name: 'org.mockito:mockito-core', version: '5.24.0' });
    expect(r.registry?.url).toBe('https://central.sonatype.com/artifact/org.mockito/mockito-core/5.24.0');
    expect(installLine(r)).toBe('Maven: org.mockito:mockito-core:5.24.0');
  });
  it('a crate with the same name that does not link back to the project is not used', async () => {
    const src = varied('clap-6454', (u, a) => (u.includes('/systems/cargo/') ? { ...a, json: { ...a.json, links: [{ label: 'SOURCE_REPO', url: 'https://github.com/someone-else/clap' }] } } : a));
    const r = await resolve(src, parseLink(savedCase('clap-6454').asked)!, { now: NOW });
    expect(r.stop).toBe('released');
    expect(r.registry).toBeFalsy();
    expect(r.registryNote).toMatch(/crates\.io/);
  });
  it('a Go tag whose major number does not fit the module path is not used', () => {
    expect(goVersion('v1.9.0', 'github.com/spf13/cobra')).toBe('v1.9.0');
    expect(goVersion('v2.0.0', 'github.com/a/b/v2')).toBe('v2.0.0');
    expect(goVersion('v2.0.0', 'github.com/a/b/v3')).toBeNull();
    expect(goVersion('v3.1.0', 'github.com/a/b')).toBe('v3.1.0+incompatible');
    expect(goVersion('release-1', 'github.com/a/b')).toBeNull();
  });
});

describe('the other ends', () => {
  it('rule 1: closed as not planned is never Fixed: Will not be fixed (vite 24330)', async () => {
    const r = await go('vite-24330');
    expect(r.end).toBe('wontfix');
    expect(r.fixed).toBeNull();
    expect(r.stop).toBe('reported');
  });

  it('rule 21: closed with no change found is "Closed, change not traced", never Released (vite 24153)', async () => {
    const r = await go('vite-24153');
    expect(r.end).toBe('untraced');
    expect(r.released).toBeNull();
    expect(r.stop).toBe('reported');
  });

  it('rule 7: a reopened issue is back at Reported, with a note (vite 21276)', async () => {
    const r = await go('vite-21276');
    expect(r.stop).toBe('reported');
    expect(r.reopened).toBe(true);
    expect(r.notes.join(' ')).toMatch(/reopened/i);
  });

  it('a long open issue stays at Reported (TypeScript 19573)', async () => {
    const r = await go('typescript-19573');
    expect(r.stop).toBe('reported');
    expect(r.end).toBeNull();
    expect(r.reportedAt?.startsWith('2017-10-30')).toBe(true);
  });

  it('rule 6: a withdrawn version is Release pulled (vite 24146 with its npm version marked deprecated)', async () => {
    const src = varied('vite-24146', (u, a) => (u.startsWith('https://registry.npmjs.org/vite/8.4.0') ? { ...a, json: { ...a.json, deprecated: 'broken build, use 8.4.1' } } : a));
    const r = await resolve(src, parseLink(savedCase('vite-24146').asked)!, { now: NOW });
    expect(r.end).toBe('pulled');
    expect(r.registry).toBeNull();
    expect(r.notes.join(' ')).toMatch(/withdrawn/i);
  });

  it('rule 8: a renamed project is followed to its new address (zeit/next.js is now vercel/next.js)', async () => {
    const r = await go('nextjs-moved');
    expect(r.url).toMatch(/github\.com\/vercel\/next\.js\//);
    expect(r.asked).toMatch(/zeit\/next\.js/);
    expect(r.target).toMatchObject({ owner: 'vercel', repo: 'next.js' });
  });

  it('rule 9: a private or missing link: "Only public links can be tracked", never an error page', async () => {
    await expect(go('missing-repo')).rejects.toThrow('Only public links can be tracked.');
    await expect(go('missing-repo')).rejects.toBeInstanceOf(ReadError);
  });
});

describe('failed reads (rules 10 and 19)', () => {
  it('rule 10: a rate limit changes no stop: the last good read is kept, with what failed', async () => {
    const good = await go('rails-58875');
    const limited: Source = { get: async () => ({ status: 403, json: { message: 'API rate limit exceeded' } }) };
    const r = await resolve(limited, parseLink(savedCase('rails-58875').asked)!, { now: new Date('2026-12-09T00:00:00Z') }, good);
    expect(r.stop).toBe(good.stop);
    expect(r.readAt).toBe(good.readAt);
    expect(r.couldNotRead).toMatch(/limit/i);
  });

  it('rule 10: with no last good read, a failed read is an error the screen can name', async () => {
    const down: Source = { get: async () => ({ status: 502, json: null }) };
    await expect(resolve(down, parseLink('https://github.com/a/b/issues/1')!, { now: NOW })).rejects.toThrow(/could not read/i);
  });

  it('rule 19: an unchanged answer (304) gives back the saved body and spends nothing', async () => {
    const store = new Map<string, { etag: string; json: unknown }>();
    let calls = 0;
    const inner: Source = { get: async (_u) => { calls++; return calls === 1 ? { status: 200, json: { n: 1 }, etag: 'W/"a"' } : { status: 304, json: null }; } };
    const s = withEtags(inner, { get: async (k) => store.get(k), set: async (k, v) => { store.set(k, v); } });
    const a = await s.get('https://api.github.com/x');
    const b = await s.get('https://api.github.com/x');
    expect(a.json).toEqual({ n: 1 });
    expect(b.json).toEqual({ n: 1 });
    expect(b.status).toBe(200);
    expect(s.spent()).toBe(1);
    expect(s.unchanged()).toBe(1);
  });
});

describe('a security advisory, read through OSV', () => {
  it('follows a GHSA id to the first fixed version on the registry, and never dates the fix after that version (pydantic GHSA-mr82-8j83-vxmv)', async () => {
    const r = await go('osv-pydantic-redos');
    expect(r.kind).toBe('advisory');
    expect(r.title).toBe('Pydantic regular expression denial of service');
    expect(r.stop).toBe('registry');
    expect(r.registry).toMatchObject({ system: 'pypi', name: 'pydantic', version: '2.4.0' });
    expect(installLine(r)).toBe('pip install pydantic==2.4.0');
    expect(Date.parse(r.fixed!.at)).toBeLessThanOrEqual(Date.parse(r.registry!.at!));
  });
});

// The transcript of the headline case: every outside read in order with its answer, then the route and the wake comment.
// WRITE=1 writes it. The file is a working file; where it is not there (the public copy) the check skips and says so.
import { existsSync as existsT, readFileSync as readT, writeFileSync as writeT } from 'node:fs';
import { fileURLToPath as pathT } from 'node:url';
import { wakeComment } from '../src/wake';
describe('the recorded run of the headline case', () => {
  it('aiohttp 13830: the transcript matches the saved live reads of 9 Dec 2026', async ({ skip }) => {
    const c = savedCase('aiohttp-13830');
    const file = JSON.parse(readT(pathT(new URL('../src/fixtures/saved/aiohttp-13830.json', import.meta.url)), 'utf8'));
    const reads: string[] = [];
    const src: Source = { get: async (u) => { const a = await c.source.get(u); reads.push(`${a.status} ${u}`); return a; } };
    const r = await resolve(src, parseLink(c.asked)!, { now: new Date(file.readAt) });
    const lines = [
      `Out for Delivery, one run on the link ${c.asked}`,
      `Read live on ${file.readAt} by the recorder (test/record.test.ts, RECORD=1), replayed here from the saved answers.`,
      '',
      'Outside reads, in order (HTTP status, address):',
      ...reads.map((x) => `  ${x}`),
      '',
      `Stop reached: ${r.stop}`,
      `Merged: ${r.fixed?.at ?? "no"} (pull request ${r.fixed?.pull}, commit ${r.fixed?.commit})`,
      `Release that holds it: ${r.released?.tag} on ${r.released?.at}, known by: ${r.released?.how}`,
      `On the registry: ${r.registry?.name} ${r.registry?.version} on ${r.registry?.at}`,
      ...r.notes.map((n) => `Note: ${n}`),
      '',
      'The wake comment it writes:',
      wakeComment(r),
      '',
    ];
    const text = lines.join('\n');
    const out = pathT(new URL('../../../../docs/reports/out-for-delivery/aiohttp-13830-transcript.txt', import.meta.url));
    skip(!existsT(out) && process.env.WRITE !== '1', 'needs docs/reports/out-for-delivery/aiohttp-13830-transcript.txt, a working file that is not in the public copy');
    if (process.env.WRITE === '1') writeT(out, text);
    expect(readT(out, 'utf8').replace(/\r\n/g, '\n')).toBe(text); // a checkout may turn line ends into CRLF
    expect(text).toMatch(/compare\/v3\.14\.4\.\.\.e11d283/); // ancestry was asked and said diverged
    expect(text).toMatch(/known by: notes/);
  });
});

// Rule 78: the wake comment says when the fix shipped only as a copy, since that is the thing no other tool sees.
// aiohttp pull request 13830 was merged on master (no release) and copied into 3.14.4.
describe('rule 78: the wake comment names a copied fix', () => {
  it('aiohttp 13830: the comment says the fix was copied into v3.14.4', async () => {
    const c = savedCase('aiohttp-13830');
    const r = await resolve(c.source, parseLink(c.asked)!, { now: new Date(c.readAt) });
    const text = wakeComment(r);
    expect(text).toContain('The fix was merged on another branch and copied into v3.14.4.');
    expect(text.indexOf('copied into')).toBeGreaterThan(text.indexOf('Released v3.14.4'));
  });
  it('the same route with a release tag that holds the commit carries no such line', async () => {
    const c = savedCase('aiohttp-13830');
    const r = await resolve(c.source, parseLink(c.asked)!, { now: new Date(c.readAt) });
    const held = { ...r, released: { ...r.released!, how: 'ancestry' as const } };
    expect(wakeComment(held)).not.toContain('copied into');
  });
});

// Rule 88: GitHub answers 404 both for an issue that does not exist and for a private project. When the project itself
// reads as public, the number is wrong: the app says "Not found" and asks to check the number. Otherwise it stays
// "Only public links can be tracked."
describe('rule 88: a missing number in a public project is "not found", not "not public"', () => {
  const stub = (repo: number): Source => ({ get: async (u: string) => (/\/issues\/\d+$/.test(u) ? { status: 404, json: { message: 'Not Found' } } : /\/repos\/[^/]+\/[^/]+$/.test(u) ? { status: repo, json: repo === 200 ? { private: false } : { message: 'Not Found' } } : { status: 500, json: null }) as Answer });
  it('public project, no such issue: kind "missing" and the message asks to check the number', async () => {
    const e = await resolve(stub(200), parseLink('https://github.com/pydantic/pydantic/issues/99999999')!, { now: new Date('2026-12-09T12:00:00Z') }).catch((x) => x);
    expect(e).toBeInstanceOf(ReadError);
    expect(e.kind).toBe('missing');
    expect(e.message).toBe('Not found: pydantic/pydantic has no issue or pull request 99999999. Check the number.');
  });
  it('the project does not read as public: kind "private", as before', async () => {
    const e = await resolve(stub(404), parseLink('https://github.com/someone/private-thing/issues/3')!, { now: new Date('2026-12-09T12:00:00Z') }).catch((x) => x);
    expect(e.kind).toBe('private');
    expect(e.message).toBe('Only public links can be tracked.');
  });
});

// Rule 88, as the app reads: the app slims the project answer before it keeps it, and an answer saved before the slim
// kept "private" has no such field. A project that answers 200 to a read with no user key is public.
describe('rule 88 through the app\'s slimmed reader', () => {
  it('slim keeps "private", and a 200 project answer with no "private" field still gives "missing"', async () => {
    expect(slim('https://api.github.com/repos/pydantic/pydantic', { full_name: 'pydantic/pydantic', private: false, owner: {} })).toHaveProperty('private', false);
    const src: Source = { get: async (u: string) => (/\/issues\/\d+$/.test(u) ? { status: 404, json: { message: 'Not Found' } } : { status: 200, json: { full_name: 'pydantic/pydantic' } }) as Answer };
    const e = await resolve(src, parseLink('https://github.com/pydantic/pydantic/issues/99999999')!, { now: new Date('2026-12-09T12:00:00Z') }).catch((x) => x);
    expect(e.kind).toBe('missing');
  });
});
