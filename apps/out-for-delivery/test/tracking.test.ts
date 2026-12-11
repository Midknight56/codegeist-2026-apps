// The Jira side of tracking, against fakes of Jira, storage and the route reader (rules 9, 10, 12, 13, 14, 20, 22).
import { describe, expect, it, beforeEach } from 'vitest';
import { ReadError, type Route, type Target, targetKey, parseLink } from '@cg/engine-out-for-delivery';
import { track, untrack, checkTarget, wakeNow, noteLinks, trackersOn, allTrackers, fieldValue, forgetItem, targets, refusedLink, type Ports, type Item } from '../server/tracking';

const NOW = new Date('2026-12-08T19:00:00Z');
const PYD = 'https://github.com/pydantic/pydantic/issues/13993';
const RAILS = 'https://github.com/rails/rails/pull/58875';

function route(link: string, over: Partial<Route> = {}): Route {
  const t = parseLink(link)!;
  return {
    asked: link, url: link, target: t, kind: 'issue', title: 'A fix', stop: 'reported', end: null, reopened: false,
    reportedAt: '2026-10-14T00:00:00Z', fixed: null, released: null, registry: null, registryNote: null, notHeldBy: [], notes: [],
    readAt: NOW.toISOString(), couldNotRead: null, ...over,
  };
}
const ARRIVED = (link: string) => route(link, {
  stop: 'registry', fixed: { at: '2026-10-14T00:00:00Z', commit: 'abc', pull: 13997, how: 'pull' },
  released: { tag: 'v2.14.2', at: '2026-10-29T00:00:00Z', url: 'https://github.com/pydantic/pydantic/releases/tag/v2.14.2', prerelease: false, how: 'notes', first: true },
  registry: { system: 'pypi', name: 'pydantic', version: '2.14.2', at: '2026-10-29T00:00:00Z', pulled: false, url: 'https://pypi.org/project/pydantic/2.14.2/' } as any,
});
const MERGED = (link: string) => route(link, { stop: 'fixed', fixed: { at: '2026-09-25T00:00:00Z', commit: 'def', pull: 58875, how: 'merged' } });

interface World {
  ports: Ports; kv: Map<string, any>; reads: string[]; comments: { id: string; text: string; internal?: boolean }[]; moves: string[]; unflags: string[];
  remembered: string[]; fields: Map<string, string | null>; routes: Map<string, Route | Error>; items: Map<string, Item>; hidden: Set<string>; readOnly: Set<string>; cannotEdit: Set<string>; asked: string[]; moveTo: Record<string, string>;
}
function world(): World {
  const w = { kv: new Map(), reads: [], remembered: [], comments: [], moves: [], unflags: [], fields: new Map(), routes: new Map(), items: new Map(), hidden: new Set<string>(), readOnly: new Set<string>(), cannotEdit: new Set<string>(), asked: [], moveTo: {} } as unknown as World;
  const item = (k: string) => [...w.items.values()].find((i) => i.key === k || i.id === k) ?? null;
  w.ports = {
    kv: {
      get: async (k) => structuredClone(w.kv.get(k)), set: async (k, v) => { w.kv.set(k, structuredClone(v)); }, delete: async (k) => { w.kv.delete(k); },
      // like Forge storage's keyPolicy FAIL_IF_EXISTS: one atomic step, no await between the look and the write
      setIfAbsent: async (k, v) => { if (w.kv.has(k)) return false; w.kv.set(k, structuredClone(v)); return true; },
    },
    route: async (t: Target) => {
      const key = targetKey(t);
      w.reads.push(key);
      const r = w.routes.get(key);
      if (!r) throw new ReadError('private', 'The host answered 404: it is private or gone.');
      if (r instanceof Error) throw r;
      return { route: r };
    },
    stored: async (key) => { const r = w.routes.get(key); return r && !(r instanceof Error) ? { route: r } : null; },
    itemAsPerson: async (k) => (w.hidden.has(k) ? null : item(k)),
    itemAsApp: async (k) => item(k),
    canEdit: async (id) => !w.readOnly.has(id),
    writerMayEdit: async (account) => { w.asked.push(account); return !w.cannotEdit.has(account); },
    comment: async (id, text, _mention, internal) => { w.comments.push({ id, text, ...(internal ? { internal } : {}) }); },
    unflag: async (id) => { w.unflags.push(id); },
    move: async (id, status) => { w.moves.push(`${id}>${status}`); return true; },
    setField: async (id, v) => { w.fields.set(id, v); },
    settings: async () => ({ moveTo: w.moveTo }),
    remember: async (id) => { w.remembered.push(id); },
    now: () => NOW,
  };
  return w;
}
const keyOf = (link: string) => targetKey(parseLink(link)!);
/** Text of a work item with the account that wrote it; an editor unless said otherwise. */
const typed = (text: string, ...by: string[]) => [{ text, by: by.length ? by : ['editor'] }];

let w: World;
beforeEach(() => {
  w = world();
  for (let n = 1; n <= 5; n++) w.items.set(String(100 + n), { id: String(100 + n), key: `OD-${n}`, summary: `Item ${n}`, done: false, projectKey: 'OD', assignee: null });
  w.routes.set(keyOf(PYD), ARRIVED(PYD));
  w.routes.set(keyOf(RAILS), MERGED(RAILS));
});

describe('rule 9: only public links', () => {
  it('a private or missing link is refused in plain words, never an error', async () => {
    const r = await track(w.ports, { issueKey: 'OD-1', link: 'https://github.com/someone/private/issues/1', by: 'acc-1' });
    expect(r.ok).toBe(false);
    expect(r.message).toBe('Not tracked. Only public links can be tracked.');
    expect(await trackersOn(w.ports, '101')).toEqual([]);
  });
  it('text that is not a link is refused the same way', async () => {
    const r = await track(w.ports, { issueKey: 'OD-1', link: 'please track my bug', by: 'acc-1' });
    expect(r.message).toBe('Not tracked. Only public links can be tracked.');
  });
});

describe('rule 13: who may track, and done work items', () => {
  it('a person who cannot see the work item cannot track on it', async () => {
    w.hidden.add('OD-2');
    const r = await track(w.ports, { issueKey: 'OD-2', link: RAILS, by: 'acc-1' });
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/^Not tracked\. You cannot see OD-2/);
  });
  it('a work item that is already done is woken but never moved', async () => {
    w.moveTo = { OD: 'Ready' };
    w.items.get('101')!.done = true;
    await track(w.ports, { issueKey: 'OD-1', link: PYD, by: 'acc-1' });
    expect(w.comments).toHaveLength(1);
    expect(w.moves).toEqual([]);
  });
  it('an open work item is moved to the status an admin set', async () => {
    w.moveTo = { OD: 'Ready' };
    await track(w.ports, { issueKey: 'OD-1', link: PYD, by: 'acc-1' });
    expect(w.moves).toEqual(['101>Ready']);
  });
});

// The wake writes as the app (comment, flag, status), so a person may track, stop or wake only on a work item they may edit.
describe('who may change what a work item tracks', () => {
  const NO = (word: string) => `${word}. You need the right to edit OD-1.`;
  it('a person who can only see the work item cannot track on it, and nothing is read or written', async () => {
    w.readOnly.add('101');
    const r = await track(w.ports, { issueKey: 'OD-1', link: PYD, by: 'acc-1' });
    expect(r).toMatchObject({ ok: false, message: NO('Not tracked') });
    expect(await trackersOn(w.ports, '101')).toEqual([]);
    expect([w.reads, w.comments, w.unflags, w.moves, w.remembered, [...w.fields]]).toEqual([[], [], [], [], [], []]);
  });
  it('an editor is not refused', async () => {
    expect((await track(w.ports, { issueKey: 'OD-1', link: PYD, by: 'acc-1' })).ok).toBe(true);
  });
  it('when the right cannot be checked the answer is no', async () => {
    w.ports.canEdit = async () => { throw new Error('Jira answered 500'); };
    const r = await track(w.ports, { issueKey: 'OD-1', link: PYD, by: 'acc-1' });
    expect(r).toMatchObject({ ok: false, message: NO('Not tracked') });
    expect(await trackersOn(w.ports, '101')).toEqual([]);
  });
  it('they cannot stop a link or wake the work item either', async () => {
    await track(w.ports, { issueKey: 'OD-1', link: RAILS, by: 'acc-1', wakeAt: 'fixed', wake: false });
    w.readOnly.add('101');
    expect(await untrack(w.ports, { issueKey: 'OD-1', link: RAILS, by: 'acc-2' })).toMatchObject({ ok: false, message: NO('Not stopped') });
    expect(await wakeNow(w.ports, { issueKey: 'OD-1', link: RAILS, by: 'acc-2' })).toMatchObject({ ok: false, message: NO('Not woken') });
    expect(await trackersOn(w.ports, '101')).toHaveLength(1);
    expect(w.comments).toEqual([]);
  });
});

describe('at most 5 tracked links on one work item, whatever the way in', () => {
  const link = (n: number) => `https://github.com/owner/repo/issues/${n}`;
  beforeEach(() => { for (let n = 1; n <= 7; n++) w.routes.set(keyOf(link(n)), route(link(n))); });
  const five = async () => { for (let n = 1; n <= 5; n++) expect((await track(w.ports, { issueKey: 'OD-1', link: link(n), by: 'acc-1' })).ok).toBe(true); };
  it('the sixth by hand or by the agent is refused in plain words and changes nothing', async () => {
    await five();
    const before = [structuredClone([...w.kv]), w.reads.length, [...w.fields]];
    const r = await track(w.ports, { issueKey: 'OD-1', link: link(6), by: 'acc-1' });
    expect(r).toMatchObject({ ok: false, message: 'Not tracked. OD-1 already tracks 5 links, the most it can. Stop one first.' });
    expect([[...w.kv], w.reads.length, [...w.fields]]).toEqual(before);
  });
  it('one of the five can still be changed', async () => {
    await five();
    expect((await track(w.ports, { issueKey: 'OD-1', link: link(3), by: 'acc-1', wakeAt: 'fixed' })).ok).toBe(true);
    expect(await trackersOn(w.ports, '101')).toHaveLength(5);
  });
  it('a link found in the text does not make a sixth', async () => {
    await five();
    expect(await noteLinks(w.ports, '101', typed(`Blocked by ${link(6)} and ${link(7)}`), 'acc-1')).toBe(0);
    expect(await trackersOn(w.ports, '101')).toHaveLength(5);
  });
});

// A link found in text is tracked only when whoever wrote that text may edit the work item.
describe('a link written in a comment', () => {
  const note = (...parts: { text: string; by: string[] }[]) => noteLinks(w.ports, '101', parts, 'someone');
  beforeEach(() => { w.cannotEdit.add('customer'); w.cannotEdit.add('commenter'); });
  it('by a person who may edit is tracked and wakes', async () => {
    expect(await note(...typed(`Blocked by ${PYD}`, 'editor'))).toBe(1);
    expect(w.comments).toHaveLength(1);
    expect(await refusedLink(w.ports, '101')).toBe(false);
  });
  it('by a person who may only comment, or a portal customer, is not tracked and nothing is read or written', async () => {
    for (const who of ['commenter', 'customer']) {
      expect(await note(...typed(`Blocked by ${PYD}`, who))).toBe(0);
      expect(await trackersOn(w.ports, '101')).toEqual([]);
      expect([w.reads, w.comments, w.unflags, w.moves, [...w.fields]]).toEqual([[], [], [], [], []]);
      expect(await refusedLink(w.ports, '101')).toBe(true);
    }
  });
  it('is not tracked when the right cannot be checked, or the writer is unknown', async () => {
    w.ports.writerMayEdit = async () => { throw new Error('Jira answered 403'); };
    expect(await note(...typed(`Blocked by ${PYD}`, 'editor'))).toBe(0);
    expect(await note({ text: `Blocked by ${PYD}`, by: [] })).toBe(0);
    expect(await trackersOn(w.ports, '101')).toEqual([]);
    expect(await refusedLink(w.ports, '101')).toBe(true);
  });
  it('edited by someone who may not is not tracked, though an editor first wrote the comment', async () => {
    expect(await note(...typed(`Blocked by ${PYD}`, 'editor', 'commenter'))).toBe(0);
  });
  it('is tracked when an editor writes the same link too, and nothing is said then', async () => {
    expect(await note(...typed(`Blocked by ${PYD}`, 'customer'), ...typed(`Blocked by ${PYD}`, 'editor'))).toBe(1);
    expect(await refusedLink(w.ports, '101')).toBe(false);
  });
  it('is no longer spoken of once an editor adds it with Track, or the comment is gone', async () => {
    await note(...typed(`Blocked by ${PYD}`, 'customer'));
    await track(w.ports, { issueKey: 'OD-1', link: PYD, by: 'editor' });
    expect(await refusedLink(w.ports, '101')).toBe(false);
    await note(...typed(`Blocked by ${RAILS}`, 'customer'));
    expect(await refusedLink(w.ports, '101')).toBe(true);
    await note(...typed('Nothing here any more', 'customer'));
    expect(await refusedLink(w.ports, '101')).toBe(false);
  });
  it('asks Jira once for each writer, and not at all about links already tracked', async () => {
    await note(...typed(`Blocked by ${PYD}`, 'editor'), ...typed(`Blocked by ${RAILS}`, 'editor'));
    expect(w.asked).toEqual(['editor']);
    w.asked.length = 0;
    await note(...typed(`Blocked by ${PYD}`, 'editor'));
    expect(w.asked).toEqual([]);
  });
  it('is forgotten with the work item', async () => {
    await note(...typed(`Blocked by ${PYD}`, 'customer'));
    await forgetItem(w.ports, '101');
    expect(await refusedLink(w.ports, '101')).toBe(false);
  });
});

describe('the wake on a service project', () => {
  it('is asked for as an internal note, and as an ordinary comment elsewhere', async () => {
    w.items.get('101')!.service = true;
    await track(w.ports, { issueKey: 'OD-1', link: PYD, by: 'acc-1' });
    await track(w.ports, { issueKey: 'OD-2', link: PYD, by: 'acc-1' });
    expect(w.comments.map((c) => [c.id, !!c.internal])).toEqual([['101', true], ['102', false]]);
  });
});

describe('the wake', () => {
  it('a fix that already arrived wakes at once: one comment, the flag off, the field set', async () => {
    const r = await track(w.ports, { issueKey: 'OD-1', link: PYD, by: 'acc-1' });
    expect(r.ok).toBe(true);
    expect(r.woke).toBe(true);
    expect(w.comments).toHaveLength(1);
    expect(w.comments[0].text).toMatch(/can be installed now/);
    expect(w.comments[0].text).toMatch(/Released v2\.14\.2 on 29 Oct 2026/);
    expect(w.unflags).toEqual(['101']);
    expect(w.fields.get('101')).toBe('On the registry');
  });
  it('a fix that is merged and not released sets the field and wakes nothing', async () => {
    const r = await track(w.ports, { issueKey: 'OD-2', link: RAILS, by: 'acc-1' });
    expect(r.ok).toBe(true);
    expect(r.woke).toBe(false);
    expect(w.comments).toEqual([]);
    expect(w.fields.get('102')).toBe('Fixed');
  });
  it('rule 12: two runs of the scheduler make one comment and one move', async () => {
    w.moveTo = { OD: 'Ready' };
    await track(w.ports, { issueKey: 'OD-2', link: RAILS, by: 'acc-1' });
    w.routes.set(keyOf(RAILS), { ...ARRIVED(RAILS), fixed: { at: '2026-09-25T00:00:00Z', commit: 'def', pull: 58875, how: 'merged' } });
    await Promise.all([checkTarget(w.ports, keyOf(RAILS)), checkTarget(w.ports, keyOf(RAILS))]);
    await checkTarget(w.ports, keyOf(RAILS));
    expect(w.comments).toHaveLength(1);
    expect(w.moves).toEqual(['102>Ready']);
  });
  it('rule 10: a failed read changes no stop and wakes nothing', async () => {
    await track(w.ports, { issueKey: 'OD-2', link: RAILS, by: 'acc-1' });
    w.routes.set(keyOf(RAILS), { ...ARRIVED(RAILS), couldNotRead: 'The hourly read limit of this site was reached.' });
    await checkTarget(w.ports, keyOf(RAILS));
    expect(w.comments).toEqual([]);
    expect(w.fields.get('102')).toBe('Fixed');
  });
  it('a link that is only shown, not tracked with a wake, never comments', async () => {
    await track(w.ports, { issueKey: 'OD-1', link: PYD, by: 'acc-1', wake: false });
    expect(w.comments).toEqual([]);
    expect(w.fields.get('101')).toBe('On the registry');
  });
});

describe('rule 22: one upstream item, read once per check', () => {
  it('tracked from five work items, it is read once and each work item is woken once', async () => {
    for (let n = 1; n <= 5; n++) await track(w.ports, { issueKey: `OD-${n}`, link: RAILS, by: 'acc-1' });
    w.routes.set(keyOf(RAILS), { ...ARRIVED(RAILS) });
    w.reads.length = 0;
    const r = await checkTarget(w.ports, keyOf(RAILS));
    expect(w.reads).toEqual([keyOf(RAILS)]);
    expect(r.woke).toBe(5);
    expect(w.comments.map((c) => c.id).sort()).toEqual(['101', '102', '103', '104', '105']);
  });
});

describe('wake now', () => {
  it('before the stop is reached it refuses with the reason', async () => {
    await track(w.ports, { issueKey: 'OD-2', link: RAILS, by: 'acc-1' });
    const r = await wakeNow(w.ports, { issueKey: 'OD-2', link: RAILS, by: 'acc-1' });
    expect(r).toEqual({ ok: false, message: 'Not woken. The fix is merged but not in a release yet.' });
    expect(w.comments).toEqual([]);
  });
  it('on a link that is not tracked on that work item it says so', async () => {
    const r = await wakeNow(w.ports, { issueKey: 'OD-3', link: RAILS, by: 'acc-1' });
    expect(r.message).toBe('Not woken. OD-3 does not track that link.');
  });
});

describe('rule 14: links found in work item text', () => {
  it('"blocked by" beside a link starts a tracker with a wake; "see also" only shows it', async () => {
    await noteLinks(w.ports, '103', typed(`Blocked by ${PYD}. See also ${RAILS} for background.`), 'acc-2');
    const t = await trackersOn(w.ports, '103');
    expect(t.map((x) => [x.link, x.wake])).toEqual([[PYD, true], [RAILS, false]]);
    expect(w.comments.map((c) => c.id)).toEqual(['103']);
  });
  it('a link found again does not change a tracker a person set', async () => {
    await track(w.ports, { issueKey: 'OD-3', link: RAILS, by: 'acc-1' });
    await noteLinks(w.ports, '103', typed(`See also ${RAILS}`), 'acc-2');
    expect((await trackersOn(w.ports, '103'))[0].wake).toBe(true);
  });
});

describe('rule 4: every stored account id is reported each week', () => {
  it('the author of a link found in text, and a person who tracks, are both remembered; the app is not', async () => {
    await noteLinks(w.ports, '103', typed(`Blocked by ${PYD}`), 'acc-2');
    await track(w.ports, { issueKey: 'OD-2', link: RAILS, by: 'acc-1' });
    await noteLinks(w.ports, '104', typed(`Blocked by ${RAILS}`), 'app');
    expect(w.remembered).toEqual(['acc-2', 'acc-1']);
  });
});

describe('rule 12 under real concurrency: one comment per fix', () => {
  it('20 checks of the same arrived fix at once, with storage that answers in a shuffled order, comment once', async () => {
    await track(w.ports, { issueKey: 'OD-2', link: RAILS, by: 'acc-1' });
    expect(w.comments).toHaveLength(0);
    // storage like the real one, at its worst: all 20 checks read the lock key before any write lands, then the writes
    // land 5 ms apart. A read then write lock lets each check see its own write and comment; an atomic write lets one in.
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    let reads = 0, order = 0;
    let open!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    setTimeout(() => open(), 300);
    const kv = w.ports.kv;
    const isLock = (k: string) => k.startsWith('od:claim');
    const write = async <T>(k: string, f: () => Promise<T>) => {
      if (!isLock(k)) return f();
      await gate;
      await wait(5 * order++);
      return f();
    };
    w.ports.kv = {
      get: async (k) => { if (isLock(k) && ++reads >= 20) open(); return kv.get(k); },
      set: (k, v) => write(k, () => kv.set(k, v)),
      delete: (k) => kv.delete(k),
      setIfAbsent: (k, v) => write(k, () => kv.setIfAbsent!(k, v)),
    };
    w.ports.pause = () => wait(0);
    w.routes.set(keyOf(RAILS), ARRIVED(RAILS));
    const runs = await Promise.all(Array.from({ length: 20 }, () => checkTarget(w.ports, keyOf(RAILS))));
    expect(runs.reduce((n, r) => n + r.woke, 0)).toBe(1);
    expect(w.comments).toHaveLength(1);
  });
});

describe('a work item deleted in Jira', () => {
  it('loses its trackers on the next check, and an upstream item nobody waits on is no longer read', async () => {
    await track(w.ports, { issueKey: 'OD-2', link: RAILS, by: 'acc-1' });
    w.items.delete('102');
    await checkTarget(w.ports, keyOf(RAILS));
    expect(await trackersOn(w.ports, '102')).toEqual([]);
    expect(await targets(w.ports)).not.toContain(keyOf(RAILS));
    expect(w.comments).toEqual([]);
  });
  it('the delete event forgets it at once, and other work items keep tracking the same fix', async () => {
    await track(w.ports, { issueKey: 'OD-2', link: RAILS, by: 'acc-1' });
    await track(w.ports, { issueKey: 'OD-3', link: RAILS, by: 'acc-1' });
    await forgetItem(w.ports, '102');
    expect(await trackersOn(w.ports, '102')).toEqual([]);
    expect((await trackersOn(w.ports, '103')).length).toBe(1);
    expect(await targets(w.ports)).toContain(keyOf(RAILS));
  });
});

describe('untrack', () => {
  it('takes the tracker off, clears the field, and the upstream item is no longer checked for it', async () => {
    await track(w.ports, { issueKey: 'OD-2', link: RAILS, by: 'acc-1' });
    const r = await untrack(w.ports, { issueKey: 'OD-2', link: RAILS, by: 'acc-1' });
    expect(r.ok).toBe(true);
    expect(await trackersOn(w.ports, '102')).toEqual([]);
    expect(w.fields.get('102')).toBeNull();
    expect(await allTrackers(w.ports)).toEqual([]);
  });
});

describe('the field', () => {
  it('says the stop in the words of the route, and the ends by name', () => {
    expect(fieldValue(MERGED(RAILS))).toBe('Fixed');
    expect(fieldValue(route(RAILS, { end: 'wontfix' }))).toBe('Will not be fixed');
  });
});

// Rule 43: more than a notification. The wake comment lists the workaround lines the team wrote on the work item, so the
// person knows what to take out now. Only lines that name a workaround; never the app's own words; at most three.
describe('rule 43: the wake lists the workaround noted on the work item', () => {
  const desc = (lines: string[]) => JSON.stringify(['Our export', { type: 'doc', version: 1, content: lines.map((t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })) }]);
  it('quotes each workaround line under "Now you can undo"', async () => {
    w.ports.itemText = async () => desc([`Blocked by ${PYD}`, 'Workaround: pinned pydantic<2.14 in requirements.txt (our pull request 88)', 'Nothing else here.']);
    await track(w.ports, { issueKey: 'OD-1', link: PYD, by: 'acc-1', wake: true });
    expect(w.comments).toHaveLength(1);
    expect(w.comments[0].text).toMatch(/Now you can undo the workaround noted on this work item:\n• Workaround: pinned pydantic<2\.14 in requirements\.txt \(our pull request 88\)/);
    expect(w.comments[0].text).not.toContain('Nothing else here');
  });
  it('leaves out the app\'s own words and keeps at most three lines', async () => {
    w.ports.itemText = async () => desc(['The upstream item this work item waits for will not be fixed. Stop waiting and plan a workaround.', 'work around 1', 'work around 2', 'work around 3', 'work around 4']);
    await track(w.ports, { issueKey: 'OD-1', link: PYD, by: 'acc-1', wake: true });
    expect(w.comments[0].text).not.toContain('plan a workaround');
    expect((w.comments[0].text.match(/• work around/g) ?? []).length).toBe(3);
  });
  it('with no workaround noted, the comment has no such part', async () => {
    w.ports.itemText = async () => desc([`Blocked by ${PYD}`]);
    await track(w.ports, { issueKey: 'OD-1', link: PYD, by: 'acc-1', wake: true });
    expect(w.comments[0].text).not.toContain('Now you can undo');
  });
});

// Rule 88: tracking a number that does not exist in a public project says "not found", not "not public".
describe('rule 88: tracking a missing number', () => {
  it('the engine\'s "not found" message reaches the person, and nothing is stored', async () => {
    const link = 'https://github.com/pydantic/pydantic/issues/99999999';
    w.routes.set(keyOf(link), new ReadError('missing' as any, 'Not found: pydantic/pydantic has no issue or pull request 99999999. Check the number.') as any);
    const r = await track(w.ports, { issueKey: 'OD-1', link, by: 'acc-1' });
    expect(r.ok).toBe(false);
    expect(r.message).toBe('Not tracked. Not found: pydantic/pydantic has no issue or pull request 99999999. Check the number.');
    expect(await trackersOn(w.ports, '101')).toEqual([]);
  });
});
