// The Rovo actions: the agent proposes, the code checks and refuses. A refusal is text that reaches the chat word for word,
// and a refused call writes nothing.
import { beforeEach, describe, expect, it } from 'vitest';
import * as A from '../server/rovo';
import { evaluate, sampleState, type AppState } from '../static/desk/src/model';
import { SAMPLE_ITEMS } from '../../../packages/engines/first-pass/src/fixtures/sample';

let state: AppState;
let writes: string[];
const labels = new Map<string, string[]>();
const deps: A.Deps = {
  canSee: async (p) => p === 'FPASS',
  canEdit: async (p) => p === 'FPASS',
  state: async () => state,
  items: async () => [{ key: 'FPASS-1', summary: 'Add rewarded ads', tags: ['ads'], done: true, version: '2.4.0' }],
  saveRejections: async (_p, list) => { writes.push('rejections'); state = { ...state, rejections: list }; },
  labelsOf: async (k) => labels.get(k) ?? null,
  addLabels: async (k, add) => { writes.push(`labels ${k}`); labels.set(k, [...(labels.get(k) ?? []), ...add]); },
  today: () => '2026-12-15',
};
beforeEach(async () => { state = await sampleState({}, '2026-12-15T10:00:00Z', { app: 'first-pass', loadedAt: '2026-12-15T10:00:00Z', items: [] }); writes = []; labels.clear(); labels.set('FPASS-1', ['bug']); });

describe('propose_store_impact', () => {
  it('refuses a tag that is not in the list, and writes nothing', async () => {
    const r = await A.proposeStoreImpact(deps, { issueKey: 'FPASS-1', tags: 'ads, telemetry' });
    expect(r).toMatch(/^Not saved\./);
    expect(r).toContain('"telemetry" is not a store impact tag');
    expect(writes).toEqual([]);
  });
  it('adds the labels for good tags and keeps the old ones', async () => {
    const r = await A.proposeStoreImpact(deps, { issueKey: 'FPASS-1', tags: 'ads, sign in' });
    expect(r).toMatch(/^Saved\./);
    expect(labels.get('FPASS-1')).toEqual(['bug', 'si-ads', 'si-sign-in']);
  });
  it('refuses a work item the person cannot see', async () => {
    expect(await A.proposeStoreImpact(deps, { issueKey: 'OTHER-9', tags: 'ads' })).toMatch(/^Not saved\./);
    expect(await A.proposeStoreImpact(deps, { issueKey: '../x', tags: 'ads' })).toMatch(/^Not saved\./);
  });
});

describe('file_rejection', () => {
  const good = { projectKey: 'FPASS', store: 'apple', ruleId: 'A1', version: '2.4.0', quote: 'the demo account did not work', pastedText: 'We could not sign in: the demo account did not work. Please send another.' };
  it('files a rejection whose rule is in the pack and whose quote is in the pasted text', async () => {
    const n = state.rejections.length;
    const r = await A.fileRejection(deps, good);
    expect(r).toMatch(/^Saved\./);
    expect(state.rejections).toHaveLength(n + 1);
    expect(state.rejections.at(-1)).toMatchObject({ store: 'apple', ruleId: 'A1', reviewerWords: 'the demo account did not work', date: '2026-12-15' });
  });
  it.each([
    [{ ruleId: '9.9.9' }, '"9.9.9" is not a rule in the packs'],
    [{ quote: 'your app is full of bugs' }, 'is not in the pasted text'],
    [{ store: 'nowhere' }, 'is not one of the stores'],
    [{ store: 'google' }, 'is a rule of another store'],
    [{ pastedText: '' }, 'Not saved.'],
    [{ projectKey: 'SECRET' }, 'cannot see'],
  ])('refuses %j and writes nothing', async (change, words) => {
    const r = await A.fileRejection(deps, { ...good, ...change });
    expect(r).toMatch(/^Not saved\./);
    expect(r).toContain(words);
    expect(writes).toEqual([]);
  });
});

describe('draft_reviewer_reply: returns text, never sends', () => {
  it('a calm draft comes back for the person to copy', async () => {
    const r = await A.draftReviewerReply(deps, { ruleId: 'A1', reply: 'Thank you. We added a working demo account to the review notes.' });
    expect(r).toContain('First Pass never sends it');
    expect(r).toContain('working demo account');
    expect(writes).toEqual([]);
  });
  it.each(['We guarantee this will never happen again.', 'You are wrong, the account works.', 'Obviously you did not try it.'])('refuses "%s"', async (reply) => {
    expect(await A.draftReviewerReply(deps, { ruleId: 'A1', reply })).toMatch(/^Not saved\./);
  });
  it('refuses an unknown rule', async () => expect(await A.draftReviewerReply(deps, { ruleId: 'Q9', reply: 'Hello' })).toContain('"Q9" is not a rule'));
});

describe('check_review_notes: the code\'s list and the count against the limit', () => {
  it('says the count, the limit and the lines that name no finished work item', async () => {
    const r = await A.checkReviewNotes(deps, { projectKey: 'FPASS', store: 'google', version: '2.4.0', notes: 'Added rewarded ads FPASS-1\nNow ten times faster\n' + 'x'.repeat(500) });
    expect(r).toContain('of 500');
    expect(r).toContain('over the limit');
    expect(r).toContain('Now ten times faster');
  });
});

describe('the MCP tools answer from the code', () => {
  it('store_impact_for_change finds the forms a change touches', async () => {
    const r = JSON.parse(await A.storeImpactForChange(deps, { text: 'Add Google sign in and a rewarded video ad' }));
    expect(r.tags).toEqual(['ads', 'sign-in']);
    expect(r.questions.length).toBeGreaterThan(2);
    expect(JSON.parse(await A.storeImpactForChange(deps, { text: 'Fix a typo in the help page' })).tags).toEqual([]);
  });
  it('release_readiness gives the verdict line and the blockers', async () => {
    const r = JSON.parse(await A.releaseReadiness(deps, { projectKey: 'FPASS' }));
    expect(r.line).toMatch(/Do not send\. 3 things would fail review\.|Send it\./);
    expect(Array.isArray(r.blockers)).toBe(true);
    expect(await A.releaseReadiness(deps, { projectKey: 'SECRET' })).toContain('cannot see');
  });
  it('past_rejections and declaration_status', async () => {
    const p = JSON.parse(await A.pastRejections(deps, { projectKey: 'FPASS', store: 'apple' }));
    expect(p.rejections.length).toBeGreaterThan(0);
    expect(p.rejections.every((x: { store: string }) => x.store === 'apple')).toBe(true);
    const d = JSON.parse(await A.declarationStatus(deps, { projectKey: 'FPASS', store: 'google' }));
    expect(d.total).toBeGreaterThan(0);
    expect(d.answered + d.unanswered.length).toBe(d.total);
  });
});

describe('release_readiness never gives a verdict for a project that is not set up', () => {
  const bare = (): AppState => ({ answers: {}, rejections: [], facts: { fileNames: [] }, links: {}, settings: { stores: ['apple', 'google'], version: '', manual: {} }, notes: '', ledger: null });
  it('nothing checked yet: the plain sentence, no verdict, no rule list', async () => {
    state = bare();
    const r = await A.releaseReadiness(deps, { projectKey: 'FPASS' });
    expect(r).toBe('First Pass is not set up in FPASS yet. Load the starter data or pick a version with work items.');
    expect(r).not.toMatch(/Do not send|would fail|A1/);
  });
  it('a version picked but nothing read or answered is still not set up', async () => {
    state = { ...bare(), settings: { stores: ['apple'], version: '2.4.0', manual: {} } };
    expect(await A.releaseReadiness({ ...deps, items: async () => [] }, { projectKey: 'FPASS' })).toContain('not set up');
  });
  it('a version with work items and one answer gets a verdict', async () => {
    state = { ...bare(), settings: { stores: ['apple'], version: '2.4.0', manual: {} }, answers: { 'apple.hasLogin': { value: false, answeredAt: '2026-12-01T00:00:00Z' } } };
    expect(JSON.parse(await A.releaseReadiness(deps, { projectKey: 'FPASS' })).line).toMatch(/send/i);
  });
  it('a version the verdict does not cover is refused', async () => {
    const r = await A.releaseReadiness(deps, { projectKey: 'FPASS', version: '99.0' });
    expect(r).not.toMatch(/would fail|"line"/);
    expect(r).toContain('99.0');
    expect(r).toContain(state.settings.version);
  });
  it('answers that went out of date are said with the verdict', async () => {
    state = { ...state, answers: { ...state.answers, 'google.dataFormAds': { value: true, answeredAt: '2026-01-01T00:00:00Z' } } };
    const items = async () => [{ key: 'FPASS-1', summary: 'Add rewarded ads', tags: ['ads'], done: true, resolvedAt: '2026-12-10T00:00:00Z', version: '2.4.0' }];
    const r = JSON.parse(await A.releaseReadiness({ ...deps, items }, { projectKey: 'FPASS' }));
    expect(r.outOfDate.length).toBeGreaterThan(0);
    expect(r.line).toContain('out of date');
  });
});

describe('the agent and the desk count the same', () => {
  it('say the same verdict, the same warnings and the same number of old answers for the same starter data', async () => {
    const items = SAMPLE_ITEMS.map((i) => ({ ...i, key: i.key, resolvedAt: i.done ? '2026-12-14T00:00:00Z' : undefined }));
    const desk = evaluate(state, items);
    const r = JSON.parse(await A.releaseReadiness({ ...deps, items: async () => items }, { projectKey: 'FPASS' }));
    expect(r.line).toContain(desk.verdict.headline);
    expect(r.outOfDate).toHaveLength(Math.min(20, desk.stale.length));
    expect(r.blockers).toHaveLength(desk.verdict.blockers);
    expect(r.line).toContain(`${desk.stale.length} ${desk.stale.length === 1 ? 'answer is' : 'answers are'} out of date`);
  });
});

describe('a write needs the right to edit in the project, and a reply with a promise is refused', () => {
  it('a person who may only look cannot file a rejection', async () => {
    const r = await A.fileRejection({ ...deps, canEdit: async () => false }, { projectKey: 'FPASS', store: 'apple', ruleId: 'A1', quote: 'x y', pastedText: 'x y z' });
    expect(r).toMatch(/^Not saved\./);
    expect(r).toContain('edit');
    expect(writes).toEqual([]);
  });
  it.each(['We will fix this by Friday, no doubt at all.', 'It will be ready on 12 January.', 'This is fixed by tomorrow.'])('refuses "%s"', async (reply) => {
    expect(await A.draftReviewerReply(deps, { ruleId: 'A1', reply })).toMatch(/^Not saved\./);
  });
  it('a plain statement of what was changed is accepted', async () => {
    expect(await A.draftReviewerReply(deps, { ruleId: 'A1', reply: 'Thank you. We added a demo account to the review notes.' })).toContain('Draft only');
  });
});

describe('a change is read as code, not only as words', () => {
  it('names the kit and the permission it finds in the lines of a change', async () => {
    const r = JSON.parse(await A.storeImpactForChange(deps, { text: "+ implementation 'com.applovin:applovin-sdk:12.0.0'\n+ <uses-permission android:name=\"android.permission.CAMERA\"/>" }));
    expect(r.tags).toEqual(expect.arrayContaining(['ads', 'permissions']));
    expect(r.found).toEqual(expect.arrayContaining(['an ads kit (AppLovin)', 'the permission CAMERA']));
  });
  it('still reads plain words', async () => {
    expect(JSON.parse(await A.storeImpactForChange(deps, { text: 'add a subscription paywall' })).tags).toContain('purchases');
  });
});
