// The saved copy of the live examples is the engine's own reading of the saved real answers, never written by hand.
// WRITE=1 writes it again from the saved answers.
import { describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, parseLink, groupOf, historyOf, routeView } from '@cg/engine-out-for-delivery';
import { savedCase } from '@cg/engine-out-for-delivery/fixtures';

const FILE = fileURLToPath(new URL('../server/examples-saved.json', import.meta.url));
const CASES = ['pydantic-13993', 'filelock-ghsa', 'vite-24322', 'typescript-63769'];
const LINKS = ['https://github.com/pydantic/pydantic/issues/13993', 'https://github.com/advisories/GHSA-fmp2-7mgr-gp5h', 'https://github.com/vitejs/vite/pull/24322', 'https://github.com/microsoft/TypeScript/issues/63769'];

async function build() {
  const routes = [];
  const history = [];
  let readAt = '';
  for (const name of CASES) {
    const c = savedCase(name);
    if (c.readAt > readAt) readAt = c.readAt; // the latest of the saved reads
    const r = await resolve(c.source, parseLink(c.asked)!, { now: new Date(c.readAt) });
    routes.push(r);
    history.push(await historyOf(c.source, r, new Date(c.readAt)));
  }
  return { readAt, routes, history };
}

describe('the saved copy of the live examples', () => {
  it('matches the engine reading of the saved real answers', async () => {
    const want = await build();
    if (process.env.WRITE === '1') writeFileSync(FILE, JSON.stringify(want, null, 1));
    const have = JSON.parse(readFileSync(FILE, 'utf8'));
    expect(have).toEqual(want);
  });
  it('holds one that arrived, a security advisory, one on the way and one not fixed, in the order of the examples', async () => {
    const have = JSON.parse(readFileSync(FILE, 'utf8'));
    expect(have.routes.map((r: any) => groupOf(r))).toEqual(['arrived', 'arrived', 'onTheWay', 'notFixed']);
    expect(have.routes.map((r: any) => r.target.host)).toEqual(['github', 'osv', 'github', 'github']);
  });
  it('the examples on the first screen are the saved ones, in the same order (rule 40: an advisory among them)', async () => {
    const { EXAMPLES } = await import('../server/examples');
    expect(EXAMPLES.map((e) => e.link)).toEqual(LINKS);
  });
  it('the one on the way is a clean "Wait": a merged fix in a project that releases every week', async () => {
    const have = JSON.parse(readFileSync(FILE, 'utf8'));
    const i = have.routes.findIndex((r: any) => groupOf(r) === 'onTheWay');
    const v = routeView(have.routes[i], { presentation: false, now: new Date(have.readAt), ...have.history[i] });
    expect(v.advice?.verdict).toBe('Wait');
  });
});

// The comparison still (?compare in the picture copy): what the issue's own state says, beside the route the app proves.
// aiohttp 13830 was merged on master (4.0) and shipped only as a copy in 3.14.4; rails 58875 is merged and in no release yet.
const COMPARE_FILE = fileURLToPath(new URL('../server/compare-saved.json', import.meta.url));
describe('the saved copy behind the comparison still', () => {
  it('matches the engine reading of the saved real answers', async () => {
    const routes = [];
    const history = [];
    for (const name of ['aiohttp-13830', 'rails-58875']) {
      const c = savedCase(name);
      const r = await resolve(c.source, parseLink(c.asked)!, { now: new Date(c.readAt) });
      routes.push(r);
      history.push(await historyOf(c.source, r, new Date(c.readAt)));
    }
    const want = { routes, history };
    if (process.env.WRITE === '1') writeFileSync(COMPARE_FILE, JSON.stringify(want, null, 1));
    expect(JSON.parse(readFileSync(COMPARE_FILE, 'utf8'))).toEqual(want);
    expect(routes[0].released).toMatchObject({ tag: 'v3.14.4', how: 'notes' }); // the copy on the older line: found through the release notes
    expect(routes[1].released).toBeNull(); // merged, and no release holds it
  });
});


// The busy gadget picture (?busy in the picture copy): 13 saved real reads shown together, as on a site that tracks many
// fixes. The work item keys are made for the picture (APP-1 to APP-13) and the caption says so.
const BUSY_FILE = fileURLToPath(new URL('../server/busy-saved.json', import.meta.url));
const BUSY = ['aiohttp-13830', 'pydantic-13993', 'trimesh-2488', 'gitlab-ase-2056', 'filelock-ghsa', 'cobra-2228', 'clap-6454', 'mockito-3819', 'vite-24322', 'rails-58875', 'sdl-10202', 'typescript-19573', 'typescript-63769'];
describe('the saved copy behind the busy gadget picture', () => {
  it('matches the engine reading of 13 saved real answers, with a GitLab route on the registry among them', async () => {
    const routes = [];
    const history = [];
    for (const name of BUSY) {
      const c = savedCase(name);
      const r = await resolve(c.source, parseLink(c.asked)!, { now: new Date(c.readAt) });
      routes.push(r);
      history.push(await historyOf(c.source, r, new Date(c.readAt)));
    }
    const want = { readAt: '2026-12-09T17:30:00Z', cases: BUSY, routes, history };
    if (process.env.WRITE === '1') writeFileSync(BUSY_FILE, JSON.stringify(want, null, 1));
    expect(JSON.parse(readFileSync(BUSY_FILE, 'utf8'))).toEqual(want);
    expect(routes.filter((r) => r.stop === 'registry').length).toBeGreaterThanOrEqual(7);
    expect(routes[BUSY.indexOf('gitlab-ase-2056')]).toMatchObject({ stop: 'registry' });
  });
});
