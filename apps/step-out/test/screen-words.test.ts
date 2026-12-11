// Every sentence on the screens says only what the app does.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { OUTSIDE_NAMES, copy, scrub } from '../static/ui/src/copy';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const panel = vi.fn();
vi.mock('../src/panel', async (orig) => ({ ...(await orig<typeof import('../src/panel')>()), panelFor: (...a: unknown[]) => panel(...a) }));

import { whoCanApprove } from '../src/actions';

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const screens = readdirSync(new URL('../static/ui/src/', import.meta.url)).filter((x) => x.endsWith('.tsx'));

beforeEach(() => mem.clear());

describe('Presentation view reaches everything a person reads', () => {
  it('scrub swaps every outside name in any case, and the words about made up data', () => {
    const out = scrub(`${OUTSIDE_NAMES.join(', ')}. jira. Removed the starter cast. A test, made up, fake.`, true);
    for (const n of OUTSIDE_NAMES) expect(out.toLowerCase()).not.toContain(n.toLowerCase());
    expect(out).not.toMatch(/\b(sample|tests?|made up|fake)\b/i);
  });
  it('every error and note banner is scrubbed', () => {
    for (const f of screens) {
      const src = read(`static/ui/src/${f}`);
      expect(src, f).not.toMatch(/>\{error\}</);
      expect(src, f).not.toMatch(/>\{note\}</);
    }
  });
  it('the work item panel knows the view and gets plain words from the server', async () => {
    expect(read('src/panel.ts')).toMatch(/presentation/);
    mem.set('presentation', true);
    panel.mockResolvedValue({ counterparty: 'Acme', approvers: [], needed: 1, line: '', decides: [], valid: true, couldNotRead: 'Could not read: teams (the Teamwork Graph gave an error).', viewerIsKeeper: true, mustStepOut: false });
    const out = await whoCanApprove({ issueKey: 'PG-1' }, { principal: { accountId: 'k' } });
    expect(out).not.toContain('Teamwork Graph');
  });
  it('the agent prompt, the skills and the mock bridge use plain words', () => {
    const prompt = read('manifest.yml').split('prompt: |')[1].split('conversationStarters')[0];
    const skills = readdirSync(new URL('../skills/', import.meta.url)).map((d) => read(`skills/${d}/SKILL.md`)).join('\n');
    expect(prompt + skills).not.toMatch(/\b(Jira|Confluence|Rovo)\b/);
    expect(read('static/ui/src/bridge-mock.ts')).not.toContain('Sign in to Atlassian');
  });
});

describe('no claim the app cannot back', () => {
  it('does not promise that nobody approves, or that nothing ever reaches a model', () => {
    const all = JSON.stringify([copy(true), copy(false)]) + screens.map((f) => read(`static/ui/src/${f}`)).join('');
    expect(all).not.toContain('Nobody approves a deal');
    expect(all).not.toMatch(/to a model,? or to anyone/);
    expect(all).toContain('answers you ask for');
  });
});

describe('short sentences in the skills', () => {
  it('none is longer than 30 words', () => {
    for (const d of readdirSync(new URL('../skills/', import.meta.url))) {
      for (const line of read(`skills/${d}/SKILL.md`).split('\n')) {
        for (const s of line.replace(/^(description:|\d+\.|-)\s*/, '').split(/(?<=[.!?])\s+/)) expect(s.split(/\s+/).filter(Boolean).length, `${d}: ${s}`).toBeLessThanOrEqual(30);
      }
    }
  });
});

describe('the sample screens can be filmed in Presentation view', () => {
  it('a keeper can turn the view on from the sample screens, and the switch is gone once it is on', () => {
    const page = read('static/ui/src/Page.tsx');
    expect(page).toMatch(/mode === 'sample' && init\.isKeeper && !present && \(?\s*<PresentationSwitch/);
    expect(page).toMatch(/function PresentationSwitch/);
  });
});
