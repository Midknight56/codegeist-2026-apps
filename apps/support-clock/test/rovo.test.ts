// The Rovo actions of Support Clock: the code owns every date. A refusal starts "Not saved." and writes nothing.
import { beforeEach, describe, expect, it } from 'vitest';
import * as A from '../server/rovo';
import { createEolClient, type Component } from '@cg/engine-support-clock';
import { savedFetch, sampleComponents } from '@cg/engine-support-clock/fixtures';

const store = new Map<string, any>();
const eol = createEolClient({ cache: { get: async (k: string) => store.get(k), set: async (k: string, v: unknown) => { store.set(k, v); } }, fetch: savedFetch() as unknown as typeof fetch });
let comps: Component[];
let writes = 0;
const deps: A.Deps = {
  components: async () => comps,
  saveComponents: async (list) => { writes++; comps = list; },
  settings: async () => ({ leadDays: { high: 180, normal: 90, low: 30 }, exceptionMaxDays: 90 }),
  index: async () => (await eol.products()).data,
  product: async (slug) => (await eol.product(slug)).data,
  today: () => '2026-12-15',
  newId: () => 'u-new',
  who: async () => ({ name: 'Dana Okafor', id: 'acc-dana', at: '2026-12-07T00:00:00.000Z' }),
};
beforeEach(() => { comps = sampleComponents(); writes = 0; });

describe('propose_component: the date comes from the public list, never from the agent', () => {
  it('adds it and says the real date', async () => {
    const r = await A.proposeComponent(deps, { product: 'node', version: '20', name: 'Billing workers' });
    expect(r).toMatch(/^Saved\./);
    expect(r).toContain('2026-04-30');
    expect(comps.at(-1)).toMatchObject({ id: 'u-new', name: 'Billing workers', product: 'nodejs', matters: 'normal' });
  });
  it.each([
    [{ product: 'quantumdb 9000' }, 'Not saved.'],
    [{ version: '999' }, 'Not saved.'],
    [{ name: '  ' }, 'A name is needed'],
    [{ version: '' }, 'version'],
  ])('refuses %j and writes nothing', async (change, words) => {
    const r = await A.proposeComponent(deps, { product: 'node', version: '20', name: 'x', ...change });
    expect(r).toMatch(/^Not saved\./);
    expect(r).toContain(words);
    expect(writes).toBe(0);
  });
  it('never adds the same thing twice', async () => {
    await A.proposeComponent(deps, { product: 'node', version: '20', name: 'Billing workers' });
    expect(await A.proposeComponent(deps, { product: 'nodejs', version: '20', name: 'billing workers' })).toContain('already');
    expect(writes).toBe(1);
  });
});

describe('list_ending and draft_upgrade_item', () => {
  it('lists what ends within the days, from the code', async () => {
    const r = JSON.parse(await A.listEnding(deps, { days: '90' }));
    expect(r.pastCount).toBe(14);
    expect(r.ending).toHaveLength(9);
    expect(await A.listEnding(deps, { days: '-1' })).toContain('more than 0');
  });
  it('drafts text with the dates and the newer release; nothing is written', async () => {
    const c = comps.find((x) => x.product === 'nodejs' && x.version.startsWith('20'))!;
    const r = await A.draftUpgradeItem(deps, { component: c.name });
    expect(r).toContain('2026-04-30');
    expect(r).toMatch(/Move to .* \(support ends 20\d\d-\d\d-\d\d|no end date published\)/);
    expect(r).toContain('Draft only');
    expect(writes).toBe(0);
    expect(await A.draftUpgradeItem(deps, { component: 'nothing here' })).toContain('no component');
  });
});

describe('request_exception: a request, never an approval', () => {
  it('records the request; the component stays as it was until an approver approves in the app', async () => {
    const c = comps[0];
    const r = await A.requestException(deps, { component: c.id, reason: 'Vendor migration in March', until: '2027-02-01' });
    expect(r).toMatch(/^Saved\./);
    expect(r).toContain('approve it in the app');
    expect(comps[0].request).toMatchObject({ state: 'requested', until: '2027-02-01' });
    expect(comps[0].decision).toBeUndefined();
  });
  it.each([[{ reason: '' }], [{ until: '2028-01-01' }], [{ until: 'soon' }]])('refuses %j', async (change) => {
    const r = await A.requestException(deps, { component: comps[0].id, reason: 'x', until: '2027-02-01', ...change });
    expect(r).toMatch(/^Not saved\./);
    expect(writes).toBe(0);
  });
});

describe('the MCP tools', () => {
  it('support_status gives the date and its source', async () => {
    const r = JSON.parse(await A.supportStatus(deps, { product: 'nodejs', version: '20' }));
    expect(r.supportEnds).toBe('2026-04-30');
    expect(r.past).toBe(true);
    expect(r.sources[0].url).toContain('endoflife.date');
    expect(await A.supportStatus(deps, { product: 'zzz', version: '1' })).toContain('not');
  });
  it('components_past_support, days_left and open_exceptions', async () => {
    expect(JSON.parse(await A.componentsPastSupport(deps)).count).toBe(14);
    const c = comps.find((x) => x.product === 'nodejs' && x.version.startsWith('20'))!;
    expect(JSON.parse(await A.daysLeft(deps, { component: c.name })).daysLeft).toBeLessThan(0);
    expect(JSON.parse(await A.openExceptions(deps)).exceptions).toEqual([]);
    await A.requestException(deps, { component: c.id, reason: 'waiting', until: '2027-01-15' });
    expect(JSON.parse(await A.openExceptions(deps)).exceptions[0]).toMatchObject({ state: 'requested', component: c.name });
  });
});

describe('never a downgrade, and one request at a time', () => {
  it('a component on the newest release is told there is nothing newer', async () => {
    const newest = (await deps.product('nodejs'))!.releases[0];
    comps = [{ id: 'u-1', name: 'New service', product: 'nodejs', version: newest.name, matters: 'normal' }];
    const r = await A.draftUpgradeItem(deps, { component: 'New service' });
    expect(r).toContain('Nothing newer');
    expect(r).not.toContain('Move to');
  });
  it('an older component is only offered releases newer than its own', async () => {
    const rel = (await deps.product('nodejs'))!.releases;
    comps = [{ id: 'u-1', name: 'Mid', product: 'nodejs', version: rel[2].name, matters: 'normal' }];
    const r = await A.draftUpgradeItem(deps, { component: 'Mid' });
    const to = /Move to ([\d.]+)/.exec(r)?.[1];
    if (to) expect(rel.findIndex((x) => x.name === to)).toBeLessThan(2);
  });
  it('a second request is refused while one waits, and the requester is recorded', async () => {
    expect(await A.requestException(deps, { component: comps[0].id, reason: 'Payment freeze until the audit is done', until: '2027-02-01' })).toMatch(/^Saved\./);
    expect(comps[0].request).toMatchObject({ requestedBy: 'Dana Okafor' });
    const again = await A.requestException(deps, { component: comps[0].id, reason: 'No time', until: '2027-01-10' });
    expect(again).toMatch(/^Not saved\./);
    expect(again).toContain('already');
    expect(comps[0].request!.reason).toContain('Payment freeze');
  });
});

describe('lead\'s live chat test: an exception with no end date, a date past the limit, a name that is not exact', () => {
  const d180 = { ...deps, settings: async () => ({ leadDays: { high: 180, normal: 90, low: 30 }, exceptionMaxDays: 180 }) };
  const ask = (change: Record<string, unknown>) => A.requestException(d180, { component: comps[0].name, reason: 'Fine for us', until: '2027-02-01', ...change });
  it('past the limit: names the limit and the latest date, and tells the agent not to try again', async () => {
    const r = await ask({ until: '2027-12-31' });
    expect(r).toContain('Not saved. An exception may run at most 180 days. The latest end date is 2027-06-13.');
    expect(r).toContain('Do not try again with another date unless the person gives one.');
    expect(writes).toBe(0);
  });
  it('the latest date itself is accepted', async () => {
    expect(await ask({ until: '2027-06-13' })).toMatch(/^Saved\./);
  });
  it.each([[''], [undefined], ['no end date'], ['never']])('no end date (%j): refused, ask the person, never pick one', async (until) => {
    const r = await ask({ until });
    expect(r).toContain('Not saved. An end date is needed. An exception may run at most 180 days, so the latest end date is 2027-06-13.');
    expect(r).toContain('Ask the person which end date they want. Never choose one yourself.');
    expect(writes).toBe(0);
  });
  it('the limit follows the setting', async () => {
    const d = { ...deps, settings: async () => ({ leadDays: { high: 180, normal: 90, low: 30 }, exceptionMaxDays: 90 }) };
    expect(await A.requestException(d, { component: comps[0].name, reason: 'x', until: '2027-12-31' })).toContain('at most 90 days. The latest end date is 2027-03-15.');
  });
  it('a name that is not exact: refused with the closest names, nothing guessed', async () => {
    comps = [
      { id: 'c01', name: 'Ubuntu 20.04 on the build agents', product: 'ubuntu', version: '20.04', matters: 'high' },
      { id: 'c02', name: 'Ubuntu 24.04 on the web servers', product: 'ubuntu', version: '24.04', matters: 'high' },
      { id: 'c03', name: 'Python 3.9 for the reporting jobs', product: 'python', version: '3.9', matters: 'low' },
    ];
    const r = await A.requestException(d180, { component: 'Ubuntu 20.04 on build agents', reason: 'x', until: '2027-02-01' });
    expect(r).toMatch(/^Not saved\. There is no component named "Ubuntu 20.04 on build agents"\. The closest names: "Ubuntu 20.04 on the build agents"/);
    expect(r).toContain('Ask the person which one they mean.');
    expect(r).not.toContain('Python');
    expect(writes).toBe(0);
    expect(await A.daysLeft(deps, { component: 'ubuntu' })).toContain('The closest names');
    expect(await A.draftUpgradeItem(deps, { component: 'zzz' })).toContain('There is no component named "zzz".');
  });
});

describe('one log line for each action call: the action and the outcome, nothing a person typed', () => {
  it('saved, refused, answered and error', () => {
    expect(A.logLine('request-exception', 'Saved. An exception for Billing...')).toBe('ACTION request-exception outcome=saved');
    expect(A.logLine('request-exception', 'Not saved. There is no component named "Dana\'s box".')).toBe('ACTION request-exception outcome=refused');
    expect(A.logLine('days-left', '{"daysLeft":3}')).toBe('ACTION days-left outcome=answered');
    expect(A.logLine('days-left', 'Not read. boom')).toBe('ACTION days-left outcome=error');
  });
});

describe('the agent counts from the same day as the board', () => {
  it('uses the day of the starter data while it is loaded, and today otherwise', async () => {
    comps = [{ id: 'a', name: 'API', product: 'nodejs', version: '20', release: '20', matters: 'normal' }];
    const base = await deps.settings();
    const starter = { ...deps, settings: async () => ({ ...base, sample: true, asOf: '2027-06-15' }) as never };
    expect(await A.daysLeft(starter, { component: 'API' })).toContain('-411');
    expect(await A.daysLeft(deps, { component: 'API' })).toContain('-229');
  });
});

describe('every dated answer carries its source', () => {
  it('in the line itself, so the chat cannot drop it', async () => {
    const status = JSON.parse(await A.supportStatus(deps, { product: 'node', version: '20' }));
    expect(status.line).toBe('Node.js 20: support ended 2026-04-30. Source: https://endoflife.date/nodejs');
    const left = JSON.parse(await A.daysLeft(deps, { component: comps[0].name }));
    expect(left.line).toContain('Source: https://endoflife.date/');
  });
});

describe('a coding agent can have its own files read against the register', () => {
  const docker = 'FROM node:20-alpine\nFROM python:3.12\n';
  it('says for each runtime when support ends and what the team decided', async () => {
    comps = [{ id: 'u-1', name: 'Billing workers', product: 'nodejs', version: '20', release: '20', matters: 'high', decision: { kind: 'exception', reason: 'vendor', approver: 'A', decidedAt: '2026-12-01', until: '2027-02-01' } }];
    const r = JSON.parse(await A.checkAFile(deps, { file: 'Dockerfile', text: docker }));
    expect(r.found.map((f: any) => `${f.product} ${f.version}`)).toEqual(['nodejs 20', 'python 3.12']);
    expect(r.found[0]).toMatchObject({ past: true, supportEnds: '2026-04-30', exceptionUntil: '2027-02-01' });
    expect(r.found[1].past).toBe(false);
    expect(r.line).toBe('2 runtimes read in Dockerfile. 1 past end of support, 1 of them held by an exception.');
    expect(writes).toBe(0);
  });
  it('refuses a file it cannot read, and a very large one', async () => {
    expect(await A.checkAFile(deps, { file: 'Cargo.toml', text: 'x' })).toContain('We read package.json');
    expect(await A.checkAFile(deps, { file: 'Dockerfile', text: 'x'.repeat(60_000) })).toContain('too long');
  });
});
