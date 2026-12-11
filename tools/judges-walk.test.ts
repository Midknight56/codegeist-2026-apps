// Walks the live steps of the three JUDGES.md files against a real test site, with each app's own resolvers: the code runs here, the work
// items, projects and files are real. It is NOT a run inside Forge and it shows no screen. It makes sample projects and removes them again.
// Skipped unless WALK_SITE (the site address) and WALK_CREDENTIALS (a file with FORGE_EMAIL and FORGE_API_TOKEN) are set:
//   WALK_SITE=https://<site>.atlassian.net WALK_CREDENTIALS=<file> npx vitest run tools/judges-walk.test.ts
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const SITE = process.env.WALK_SITE ?? '';
const CREDENTIALS = process.env.WALK_CREDENTIALS ?? '';
const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('../apps/my-year/test/fake-kvs')).fakeKvs(mem));

function auth(): string {
  const text = readFileSync(CREDENTIALS, 'utf8');
  const pick = (name: string) => text.match(new RegExp(`^${name}=(.*)$`, 'm'))![1].trim();
  return `Basic ${Buffer.from(`${pick('FORGE_EMAIL')}:${pick('FORGE_API_TOKEN')}`).toString('base64')}`;
}
const forward = (path: any, init: any = {}) =>
  fetch(SITE + (path.value_ ?? path.value ?? String(path)), { method: init.method ?? 'GET', headers: { ...(init.headers ?? {}), Authorization: auth() }, body: init.body });

vi.mock('@forge/api', async (orig) => {
  const real: any = await orig();
  const client = { requestJira: forward, requestConfluence: forward, requestTeamworkGraph: async () => { throw new Error('the graph is not reachable from outside Forge'); } };
  const api = { ...(real.default ?? {}), asUser: () => client, asApp: () => client };
  return { ...real, default: api, asUser: api.asUser, asApp: api.asApp };
});

const me = async () => (await (await forward('/rest/api/3/myself')).json()).accountId as string;
const caller = (handler: any, accountId: string, context: object = {}) => (functionKey: string, payload: object = {}) =>
  handler({ call: { functionKey, payload }, context }, { principal: { accountId } }) as Promise<any>;
const today = () => new Date().toISOString().slice(0, 10);
const saw = (what: string, value: unknown) => console.log(`WALK | ${what} | ${typeof value === 'string' ? value : JSON.stringify(value)}`);

describe.skipIf(!SITE || !CREDENTIALS)('the judge guides, on a real site', () => {
  it('In Good Order', async () => {
    mem.clear();
    const id = await me();
    const { handler } = await import('../apps/in-good-order/src/resolvers');
    const { saveCustomerMessage } = await import('../apps/in-good-order/src/actions');
    const call = caller(handler, id);
    const home = await call('home');
    saw('home', { canMakeSampleProject: home.canMakeSampleProject, projects: home.projects.map((p: any) => p.key) });
    const first = await call('createSampleProject');
    saw('request', first.issueKey);
    saw('summary', first.summaryLine);
    saw('slots', first.report.slots.map((s: any) => `${s.slotName}: ${s.status} ${s.reasons.join('; ')}`));
    saw('message', first.message);
    saw('for you to know', first.report.files.filter((f: any) => f.infos.length).map((f: any) => `${f.name}: ${f.infos.join('; ')}`));
    saw('lock', first.lock);
    saw('agent refusal', await saveCustomerMessage({ issueKey: first.issueKey, text: 'Everything looks fine, thank you!' }, { principal: { accountId: id } }));
    const panel = caller(handler, id, { extension: { issue: { key: first.issueKey } } });
    const fixed = await panel('addCleanCopies', { issueKey: first.issueKey });
    saw('after clean copies', fixed.summaryLine);
    saw('after clean copies lock', fixed.lock);
    saw('remove', (await panel('removeSample', { issueKey: first.issueKey })).message);
    expect(first.summaryLine).toBe('6 documents needed. 3 pass. Page 2 is blank. One file is locked. One photo is too blurred.');
    expect(fixed.summaryLine).toBe('6 documents needed. 6 pass.');
  }, 240000);

  it('My Year', async () => {
    mem.clear();
    const id = await me();
    const { handler } = await import('../apps/my-year/src/resolvers');
    const { saveSectionAction } = await import('../apps/my-year/src/actions');
    const call = caller(handler, id);
    const sample = await call('sample');
    saw('sample headline', sample.headline);
    saw('forgotten', sample.forgotten.line);
    saw('start', { canMakeSampleProject: (await call('start')).canMakeSampleProject });
    saw('made', await call('makeSampleProject'));
    let count = await call('countMine', { kind: '30d' });
    saw('count at once', `${count.headline} | ${count.ledger.items.length} rows`);
    for (let i = 0; i < 3 && count.ledger.counts.finished < 3; i++) {
      await new Promise((r) => setTimeout(r, 15000));
      count = await call('countMine', { kind: '30d' });
      saw(`count after ${(i + 1) * 15} s`, count.headline);
    }
    saw('titles', count.ledger.items.map((x: any) => x.title));
    saw('could not read', count.ledger.couldNotRead);
    saw('save with a work item not done', await saveSectionAction({ section: 'achievements', text: 'I led it [PG-999].' }, { principal: { accountId: id } }));
    saw('remove', (await call('removeSampleProject')).message);
    saw('delete draft', (await call('deleteDraft')).message);
    expect(count.headline).toMatch(/^You finished 3 things in the last 30 days\./);
  }, 240000);

  it('Step Out', async () => {
    mem.clear();
    const id = await me();
    const { handler } = await import('../apps/step-out/src/resolvers');
    const { mustIStepOutAction } = await import('../apps/step-out/src/actions');
    const { checkRoute, lookBack, panelLine, quarterOf, sampleCast } = await import('@cg/engine-step-out');
    const c = sampleCast();
    saw('look back', lookBack(c.approvals, c.declarations, quarterOf(c.today), c.rules).line);
    for (const req of c.requests) {
      const r = checkRoute({ counterparty: req.counterparty, day: c.today, approvers: req.approvers, needed: req.needed, decls: c.declarations, rules: c.rules, deputies: c.deputies, groupMembers: req.groupMembers, keepers: c.keepers, names: c.names });
      saw(`sample "${(req as any).title ?? req.counterparty}" as the keeper`, panelLine(r, 'priya', c.keepers, c.names, true));
      saw(`sample "${(req as any).title ?? req.counterparty}" as Rosa`, panelLine(r, 'rosa', c.keepers, c.names, true));
    }
    const call = caller(handler, id);
    await call('claimKeeper');
    await call('addDeclaration', { counterparty: 'Acme', kind: 'ownership', share: 12, since: today() });
    const made = await call('makeSampleProject');
    saw('made', made);
    const onItem = caller(handler, id, { extension: { issue: { key: made.issueKey } } });
    const view = await onItem('setIssueData', { counterparty: 'Acme Ltd', addMe: true });
    saw('panel', view.line);
    const mine = (await call('myDeclarations')).declarations;
    await call('endDeclaration', { id: mine[0].id });
    const after = await onItem('panel');
    saw('panel after End', after.line);
    saw('must I step out', await mustIStepOutAction({ counterparty: 'Acme' }, { principal: { accountId: id } }));
    saw('remove', (await call('removeSample')).message);
    expect(view.line).toMatch(/^You must step out\. You declared a 12% share in Acme on /);
    expect(after.line).toBe('No approver here has a declared interest.');
  }, 240000);
});

describe.skipIf(!SITE || !CREDENTIALS)('seen before, on a real site', () => {
  it('a second request of the same customer names the files of the first', async () => {
    mem.clear();
    const id = await me();
    const { handler } = await import('../apps/in-good-order/src/resolvers');
    const call = caller(handler, id);
    const first = await call('createSampleProject');
    const project = first.projectKey;
    // Run from outside Forge every call is this person, so all three requests are theirs and the oldest match is the first one.
    const second = await call('loadSample', { projectKey: project });
    const third = await call('loadSample', { projectKey: project });
    saw('second request', `${second.issueKey}: ${second.seenBefore.length} seen before`);
    saw('third request', `${third.issueKey}: ${third.seenBefore.length} seen before`);
    const onThird = caller(handler, id, { extension: { issue: { key: third.issueKey } } });
    // The search runs a little behind new requests, so check again after a wait and note how long it took.
    let again = third;
    let waited = 0;
    while (again.seenBefore.length === 0 && waited < 90) {
      await new Promise((r) => setTimeout(r, 15000));
      waited += 15;
      again = await onThird('testNow', { issueKey: third.issueKey });
      saw(`third checked again after ${waited} s`, `${again.seenBefore.length} seen before`);
    }
    saw('third lines', again.report.files.flatMap((f: any) => f.infos.map((i: string) => `${f.name}: ${i}`)).slice(0, 3));
    saw('customer page', (await onThird('portal', { issueKey: third.issueKey })).seenBefore.slice(0, 2));
    const { deleteProject } = await import('../apps/in-good-order/src/jira');
    await deleteProject(project);
    saw('removed', project);
    expect(again.seenBefore.length).toBe(6);
    expect(again.seenBefore.every((x: any) => x.key === first.issueKey)).toBe(true);
  }, 300000);
});
