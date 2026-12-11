// Deleting a draft, the form for everyone, long ledgers and picking a space.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_TEMPLATE, sampleYear } from '@cg/engine-my-year';

const { mem, state } = vi.hoisted(() => ({ mem: new Map<string, unknown>(), state: { admin: false } }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const readLedger = vi.fn();
vi.mock('../src/read', () => ({ readLedger: (...a: unknown[]) => readLedger(...a) }));
vi.mock('../src/sampleproject', () => ({ isSiteAdmin: async () => state.admin, getSampleProject: async () => null, makeSampleProject: vi.fn(), removeSampleProject: vi.fn() }));
const confluence = vi.fn();
vi.mock('../src/jira', async (orig) => ({ ...(await orig<typeof import('../src/jira')>()), confluence: (...a: unknown[]) => confluence(...a) }));

import { myLedger } from '../src/actions';
import { handler } from '../src/resolvers';
import { countTiles } from '../static/ui/src/listing';

const sam = sampleYear();
const ctx = { principal: { accountId: sam.ledger.person } };
const call = (functionKey: string, payload: object = {}) => handler({ call: { functionKey, payload }, context: {} } as any, ctx as any) as Promise<any>;
const me = sam.ledger.person;

beforeEach(() => { mem.clear(); state.admin = false; readLedger.mockReset(); readLedger.mockResolvedValue({ ledger: sam.ledger, notes: { ms: 1 } }); confluence.mockReset(); });

describe('Delete my draft deletes the draft, and only the draft', () => {
  it('keeps the form, the view and the day\'s run count', async () => {
    await call('saveDraft', { sections: { achievements: 'x' } });
    await call('saveTemplate', { text: 'What did you do?' });
    await call('setPresentation', { on: true });
    await call('countMine', { kind: 'year' });
    await call('deleteDraft');
    const s = await call('start');
    expect(s.draft).toBeNull();
    expect(s.template.map((x: any) => x.title)).toEqual(['What did you do?']);
    expect(s.presentation).toBe(true);
    expect((await call('countMine', { kind: 'year' })).runsToday).toBe(2);
    expect([...mem.keys()].some((k) => k.startsWith('cache:') && k !== `cache:${me}`)).toBe(false);
  });
});

describe('a site admin can set the form everyone starts with', () => {
  it('only an admin', async () => {
    await expect(call('saveTemplate', { text: 'What did you ship?', forEveryone: true })).rejects.toThrow('Only a site admin can set the form for everyone');
  });
  it('others see it until they save their own', async () => {
    state.admin = true;
    await call('saveTemplate', { text: 'What did you ship?', forEveryone: true });
    mem.delete(`template:${me}`);
    const s = await call('start');
    expect(s.template.map((x: any) => x.title)).toEqual(['What did you ship?']);
    expect(s.formFrom).toBe('company');
    expect(s.canSetFormForAll).toBe(true);
  });
  it('an empty text takes the company form away', async () => {
    state.admin = true;
    await call('saveTemplate', { text: 'What did you ship?', forEveryone: true });
    await call('saveTemplate', { text: '', forEveryone: true });
    mem.delete(`template:${me}`);
    expect((await call('start')).template).toEqual(DEFAULT_TEMPLATE);
  });
});

describe('the agent can read a long ledger', () => {
  it('says where to read on, and reads on', async () => {
    const first = JSON.parse(await myLedger({}, ctx));
    const d = first.data ?? first;
    expect(d.next).toBe(60);
    const second = JSON.parse(await myLedger({ offset: '60', order: 'newest' }, ctx));
    expect((second.data ?? second).shown).toBeGreaterThan(0);
  });
  it('the manifest offers offset and order, and the skill knows the 30 day period', () => {
    const manifest = readFileSync('apps/my-year/manifest.yml', 'utf8');
    expect(manifest).toMatch(/offset:\s*\n\s*title:/);
    expect(manifest).toMatch(/order:\s*\n\s*title:/);
    expect(readFileSync('apps/my-year/skills/draft-my-review/SKILL.md', 'utf8')).toContain('30d');
  });
});

describe('picking a space instead of typing a key', () => {
  it('lists the spaces the person may see', async () => {
    confluence.mockResolvedValue({ ok: true, status: 200, json: async () => ({ results: [{ key: '~abc', name: 'Sam', type: 'personal' }, { key: 'TEAM', name: 'The team', type: 'global' }] }) });
    expect(await call('spaces')).toEqual({ spaces: [{ key: 'TEAM', name: 'The team' }, { key: '~abc', name: 'Sam' }] });
  });
  it('a site with no Confluence gives none', async () => {
    confluence.mockResolvedValue({ ok: false, status: 404, json: async () => ({}) });
    expect(await call('spaces')).toEqual({ spaces: [] });
  });
  it('the screen links to the page it wrote and says when copying fails', () => {
    const tabs = readFileSync('apps/my-year/static/ui/src/Tabs.tsx', 'utf8');
    expect(tabs).toContain("invoke('spaces')");
    expect(tabs).toContain('Open the page');
    expect(tabs).toContain('did not let the app copy');
  });
});

describe('words and looks', () => {
  it('pull requests are not called reviews you gave', () => {
    const labels = countTiles().map(([, l]) => l);
    expect(labels).toContain('Pull requests you worked on');
    expect(labels).not.toContain('Reviews you gave');
  });
  it('the app has its own icon', () => {
    expect(readFileSync('apps/my-year/manifest.yml', 'utf8')).toContain('icon: resource:ui;icon.svg');
    expect(readFileSync('apps/my-year/static/ui/public/icon.svg', 'utf8')).toContain('<svg');
  });
  it('the period, the start date, story points and the unsaved guard are on screen', () => {
    const app = readFileSync('apps/my-year/static/ui/src/App.tsx', 'utf8');
    expect(app).toContain('Size by story points');
    expect(app).toContain('Since a date');
    expect(app).toContain('Your changes are not saved');
    expect(app).toContain('aria-label="Change the period"');
  });
});
