// The Marketplace listing copy of My Year works in Jira only (a free listing is one product), and review checks "performs as described":
// nothing in it may speak of the wiki or answer with an error. One build flag, VITE_LISTING=1, set by tools/deploy-listing-bz.sh.
// The judges' app is built without it and keeps everything. Written first.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { DEFAULT_TEMPLATE, checkSection, sampleYear } from '@cg/engine-my-year';
import { listingManifest, listingSkill } from '../../../tools/listing-manifest-bz.mjs';

const { mem, asked } = vi.hoisted(() => ({ mem: new Map<string, unknown>(), asked: [] as string[] }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
vi.mock('@forge/bridge', () => ({ invoke: async () => ({}), router: { navigate: async () => {} }, view: { getContext: async () => ({}) } }));
vi.mock('../src/graph', () => ({ readGraph: async () => undefined }));
vi.mock('../src/jira', async (orig) => {
  const answer = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
  return {
    ...(await orig<typeof import('../src/jira')>()),
    jira: async (path: unknown) => answer(200, /\/(field|status)$/.test(String((path as any).value ?? (path as any).value_ ?? path)) ? [] : { issues: [], values: [] }),
    // what a Jira only install gets when it asks the wiki
    confluence: async (path: unknown) => {
      asked.push(String((path as any).value ?? path));
      return answer(403, {});
    },
  };
});

import { App } from '../static/ui/src/App';
import { DraftTab, ExportTab, LedgerTab, PrivacyTab } from '../static/ui/src/Tabs';
import { countTiles } from '../static/ui/src/listing';
import { readLedger } from '../src/read';
import { handler } from '../src/resolvers';
import { myCounts } from '../src/actions';

/** Any way the wiki could be spoken of on a screen. */
const WIKI = /wiki|confluence|pages? you|page written|page improved|>Pages<|to a page|a page you pick/i;
const sam = sampleYear();
const mine = { mode: 'mine' as const, ledger: sam.ledger, headline: '', forgotten: { largest: [], missing: [], line: '', byMonth: [] }, template: sam.template, draft: sam.draft, periodKind: 'year' as const };
const nothing = () => {};

const screens = (present: boolean) =>
  [
    createElement(App),
    createElement(ExportTab, { data: mine, present }),
    createElement(PrivacyTab, { data: mine, maxRuns: 6, onDeleted: nothing, present, onPresent: nothing }),
    createElement(DraftTab, { data: mine, setData: nothing, onError: nothing, present }),
    createElement(LedgerTab, { ledger: { ...sam.ledger, items: sam.ledger.items.filter((i) => i.source === 'jira') } }),
  ].map((el) => renderToStaticMarkup(el));

const listing = (on: boolean) => {
  vi.stubEnv('VITE_LISTING', on ? '1' : '');
  vi.stubEnv('MY_YEAR_LISTING', on ? '1' : '');
};
const call = (functionKey: string) => handler({ call: { functionKey, payload: {} }, context: {} } as any, { principal: { accountId: sam.ledger.person } } as any) as Promise<any>;

beforeEach(() => { mem.clear(); asked.length = 0; vi.stubGlobal('location', { search: '' }); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('the screens', () => {
  it('in the listing copy none of them speaks of the wiki', () => {
    listing(true);
    for (const present of [false, true]) for (const html of screens(present)) expect(html).not.toMatch(WIKI);
    expect(countTiles().map((t) => t[0])).not.toContain('pagesWritten');
    expect(countTiles().map((t) => t[0])).not.toContain('pagesImproved');
    expect(screens(false)[1]).toContain('Copy the text');
  });
  it('the judges\' app keeps the wiki line, the wiki export and the page counts', () => {
    listing(false);
    const [first, exportTab, privacy, draft] = screens(false);
    expect(first).toContain('Jira and Confluence');
    expect(exportTab).toContain('Write to a Confluence page');
    expect(privacy).toContain('write it to a page');
    expect(draft).toContain('>Pages<');
    expect(countTiles().map((t) => t[0])).toContain('pagesWritten');
  });
});

describe('the server', () => {
  const period = { start: '2026-01-01', end: '2026-12-31' };
  it('in the listing copy never asks the wiki, so nothing "could not be read" there', async () => {
    listing(true);
    const { ledger } = await readLedger('me-1', period);
    expect(asked).toEqual([]);
    expect(JSON.stringify(ledger.couldNotRead)).not.toMatch(/confluence/i);
  });
  it('the judges\' app still asks it', async () => {
    listing(false);
    await readLedger('me-1', period);
    expect(asked.length).toBe(2);
  });
  it('the built in example year holds no page in the listing copy, and still proves its own draft', async () => {
    listing(true);
    const s = await call('sample');
    expect(s.ledger.items.filter((i: any) => i.source === 'confluence')).toEqual([]);
    expect([s.ledger.counts.pagesWritten, s.ledger.counts.pagesImproved]).toEqual([0, 0]);
    expect(s.headline).toBe(sam.ledger && 'You finished 143 things this year. Your draft leaves out 5 of your 10 largest pieces of work, all from before June.');
    for (const section of s.template) expect(checkSection(s.draft.sections[section.id] ?? '', section, s.ledger).failures).toEqual([]);
  });
  it('the agent is not handed page counts in the listing copy', async () => {
    listing(true);
    const out = JSON.parse(await myCounts({ period: 'year' }, { principal: { accountId: 'me-1' } }));
    expect(Object.keys(out.counts).filter((k) => /^pages/.test(k))).toEqual([]);
  });
});

describe('the words the agent reads', () => {
  const file = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  it('the copy\'s manifest and skills speak of no wiki and no page kind', () => {
    const manifest = listingManifest('my-year', file('manifest.yml'), file('listing.app-id'));
    const words = [manifest, ...['draft-my-review', 'find-what-i-forgot', 'fit-the-firms-form'].map((d) => listingSkill('my-year', file(`skills/${d}/SKILL.md`)))].join('\n');
    expect(words).not.toMatch(/wiki|confluence|page-written|page-improved|\[page \d|\bwrote and reviewed/i);
    expect(DEFAULT_TEMPLATE.length).toBeGreaterThan(0);
  });
});

describe('the flag is the one the deploy script sets', () => {
  const root = fileURLToPath(new URL('../../../', import.meta.url));
  it('deploy-listing-bz.sh exports VITE_LISTING=1, and rebuilds the judges\' build afterwards', () => {
    const sh = readFileSync(`${root}tools/deploy-listing-bz.sh`, 'utf8');
    expect(sh).toMatch(/^\s*export VITE_LISTING=1$/m);
    expect(sh).toMatch(/unset VITE_LISTING/);
  });
  it('the server bundle really changes with it', () => {
    const app = `${root}apps/my-year`;
    const pagesInExample = async (flag: string) => {
      const out = `${app}/src/server.listing-test-${flag || 'off'}.cjs`;
      execFileSync(process.execPath, ['scripts/bundle-server.mjs'], { cwd: app, env: { ...process.env, VITE_LISTING: flag, MY_YEAR_LISTING: '', BUNDLE_OUT: out }, stdio: 'pipe' });
      try {
        const built = createRequire(import.meta.url)(out);
        const s = await built.handler({ call: { functionKey: 'sample', payload: {} }, context: {} }, { principal: { accountId: 'a' } });
        return s.ledger.items.filter((i: any) => i.source === 'confluence').length;
      } finally {
        rmSync(out, { force: true });
      }
    };
    return Promise.all([pagesInExample('1'), pagesInExample('')]).then(([withFlag, without]) => {
      expect(withFlag).toBe(0);
      expect(without).toBeGreaterThan(0);
    });
  }, 120000);
});
