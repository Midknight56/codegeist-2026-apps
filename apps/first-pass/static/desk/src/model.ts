import {
  readApk, readIpa, runPacks, verdict, plainText, PLAIN_STORE_NAMES, STORE_NAMES, staleAnswers, rejectionMemory, QUESTIONS, STORE_IDS, RULES, TAG_QUESTIONS, type StoreImpactTag,
  type Answers, type Context, type Rejection, type StoreId, type WorkItem, type IosFacts, type AndroidFacts, type ForgeFacts,
} from '@cg/engine-first-pass';
import {
  SAMPLE_ITEMS, SAMPLE_NOTES, SAMPLE_REJECTIONS, SAMPLE_STORES, SAMPLE_LINKS, SAMPLE_VERSION_OPEN, SAMPLE_VERSION_RELEASED, sampleAnswers,
  ipaWithFaults, ipaClean, apkWithAds, SAMPLE_APP,
} from '@cg/engine-first-pass/fixtures';

export { QUESTIONS, STORE_IDS, SAMPLE_APP, SAMPLE_VERSION_OPEN, SAMPLE_VERSION_RELEASED };
export type { Answers, Context, Rejection, StoreId, WorkItem };

// The Presentation view shows plain words instead of outside names (store, kit, tool names). Numbers do not change.
let presentation = false;
export const setPresentation = (v: boolean) => { presentation = v; };
export const isPresentation = () => presentation;
export const P = (t: string): string => (presentation ? plainText(t) : t);
export const SN = (s: StoreId): string => (presentation ? PLAIN_STORE_NAMES[s] : STORE_NAMES[s]);

export interface Facts { ios?: IosFacts; android?: AndroidFacts; forge?: ForgeFacts; fileNames: string[] }
export interface Settings { stores: StoreId[]; version: string; manual: Record<string, string>; sample?: boolean; started?: boolean; presentation?: boolean }
export interface Ledger { app: string; loadedAt: string; items: { kind: 'issue' | 'page' | 'project' | 'version' | 'other'; id: string }[] }
export interface AppState {
  answers: Answers; rejections: Rejection[]; facts: Facts; links: Record<string, number>; settings: Settings; notes: string; ledger: Ledger | null;
  canEdit: boolean;
  /** this month's fair use on the site, in GB seconds */
  fairUse?: { used: number; cap: number };
  /** an administrator of the project, who alone changes which stores are checked */
  canAdmin: boolean;
  /** build facts and notes by version; '*' is what was stored before versions were kept apart */
  all: { facts: Record<string, Facts>; notes: Record<string, string> };
}
export type Item = WorkItem & { sample?: boolean };
export interface VersionInfo { id: string; name: string; released: boolean; releaseDate: string | null }

export const emptyState = (): AppState => ({
  answers: {}, rejections: [], facts: { fileNames: [] }, links: {},
  settings: { stores: ['apple', 'google'], version: '', manual: {} }, notes: '', ledger: null,
  canEdit: true, canAdmin: true, all: { facts: {}, notes: {} },
});

const byVersion = <T,>(stored: any): Record<string, T> => (stored?.byVersion ? stored.byVersion : stored ? { '*': stored as T } : {});

export function fromServer(raw: any): AppState {
  const e = emptyState();
  const state: AppState = {
    answers: raw?.answers ?? e.answers,
    rejections: raw?.rejections ?? e.rejections,
    facts: e.facts,
    links: raw?.links ?? e.links,
    settings: { ...e.settings, ...(raw?.settings ?? {}) },
    notes: '',
    ledger: raw?.ledger ?? null,
    fairUse: raw?.fairUse,
    canEdit: raw?.canEdit !== false,
    canAdmin: raw?.canAdmin !== false,
    all: { facts: byVersion<Facts>(raw?.facts), notes: byVersion<string>(raw?.notes) },
  };
  return pickVersion(state, state.settings.version);
}

/** The screen for another version: its own build facts and notes. */
export function pickVersion(s: AppState, version: string): AppState {
  return { ...s, settings: { ...s.settings, version }, facts: s.all.facts[version] ?? s.all.facts['*'] ?? { fileNames: [] }, notes: s.all.notes[version] ?? s.all.notes['*'] ?? '' };
}

export function contextOf(s: AppState, now = new Date()): Context {
  return { now, ios: s.facts.ios, android: s.facts.android, forge: s.facts.forge, answers: s.answers, links: s.links };
}

export function evaluate(s: AppState, items: Item[], now = new Date()) {
  const ctx = contextOf(s, now);
  const results = runPacks(ctx, s.settings.stores, s.rejections);
  const stale = staleAnswers(s.answers, items);
  return { ctx, results, verdict: verdict(results, stale.length), stale, memory: rejectionMemory(s.rejections, results) };
}

// ---------- sample ----------
export function samplePlan() {
  return {
    versions: [
      { name: SAMPLE_VERSION_RELEASED, released: true, releaseDate: '2026-10-02' },
      { name: SAMPLE_VERSION_OPEN, released: false },
    ],
    items: SAMPLE_ITEMS.map((i) => ({ ref: i.key, summary: i.summary, version: i.version, done: i.done, tags: i.tags })),
  };
}

export async function sampleState(keyMap: Record<string, string>, loadedAt: string, ledger: Ledger): Promise<AppState> {
  const map = (t: string) => t.replace(/\bPG-\d+\b/g, (k) => keyMap[k] ?? k);
  const loaded = new Date(loadedAt).getTime();
  const now = new Date().toISOString();
  const answers = sampleAnswers();
  for (const [id, a] of Object.entries(answers)) {
    // two answers were given before the work that touches them: the data form (ads) and the subscription answer
    if (a) a.answeredAt = id === 'google.dataFormAds' || id === 'apple.hasSubscriptions' ? new Date(loaded - 30 * 86_400_000).toISOString() : now;
  }
  const ios = await readIpa(ipaWithFaults());
  const android = await readApk(apkWithAds());
  return {
    answers,
    rejections: SAMPLE_REJECTIONS.map((r) => ({ ...r, fixItem: r.fixItem ? (keyMap[r.fixItem] ?? r.fixItem) : undefined })),
    facts: { ios, android, fileNames: ['pocket-garden-2.4.0.ipa', 'pocket-garden-2.4.0.apk'] },
    links: { ...SAMPLE_LINKS },
    settings: { stores: [...SAMPLE_STORES], version: SAMPLE_VERSION_OPEN, manual: {}, sample: true, started: true },
    notes: map(SAMPLE_NOTES),
    ledger,
    canEdit: true,
    canAdmin: true,
    all: { facts: {}, notes: {} },
  };
}

export const SAMPLE_BUILD_FILES = {
  'pocket-garden-2.4.0.ipa (with faults)': { kind: 'ipa' as const, make: ipaWithFaults },
  'pocket-garden-2.4.0.apk': { kind: 'apk' as const, make: apkWithAds },
  'pocket-garden-2.4.0-clean.ipa': { kind: 'ipa' as const, make: ipaClean },
};

// ---------- screen words and targets ----------
/** Where "Fix it" goes: the first question of the rule that is unanswered, then a stale one, then its first; else the build. */
export function fixTarget(ruleId: string, answers: Answers, stale: string[]): { tab: 'answers'; question: string } | { tab: 'build' } {
  const asked = RULES.find((r) => r.id === ruleId)?.questions ?? [];
  const question = asked.find((q) => !answers[q]) ?? asked.find((q) => stale.includes(q)) ?? asked[0];
  return question ? { tab: 'answers', question } : { tab: 'build' };
}

export function linkedLine(checked: number, linked: number, version: string, more = false): string {
  if (more) return `${linkedLine(checked, linked, version)} These are the first ${checked}; ${version} has more.`;
  const some = linked === 0 ? 'None has linked work.' : linked === 1 ? '1 has linked work.' : `${linked} have linked work.`;
  return `${checked} ${checked === 1 ? 'work item' : 'work items'} of ${version} looked at. ${some}`;
}

const CHOICES: Record<string, string> = {
  'apple.userContent:none': 'No', 'apple.userContent:private': 'Yes, but only to people they chose', 'apple.userContent:public': 'Yes, to anyone',
  'google.formFactor:phone': 'Phone or tablet', 'google.formFactor:wear': 'Watch', 'google.formFactor:auto': 'Car',
};
export const choiceLabel = (question: string, value: string): string => CHOICES[`${question}:${value}`] ?? value.charAt(0).toUpperCase() + value.slice(1);

/** The facts of a build are kept for the project, so say when they are from another version than the one on screen. */
export function buildVersionNotice(s: AppState): string | null {
  const version = s.settings.version;
  const other = [s.facts.android?.versionName, s.facts.ios?.version].find((v) => v && v !== version);
  return version && other ? `The build you checked says ${other}. You are looking at version ${version}.` : null;
}

// ---------- this browser's own view ----------
const VIEW = 'fp.presentation';
export const recallView = (): boolean => { try { return localStorage.getItem(VIEW) === '1'; } catch { return false; } };
export const rememberView = (on: boolean): void => { try { localStorage.setItem(VIEW, on ? '1' : '0'); } catch { /* a browser that keeps nothing */ } };

/** The result as words a release lead can paste into a release note or a work item. */
export function signOff(s: AppState, ev: { verdict: { headline: string }; results: { ruleId: string; level: string; blocks?: boolean; status: string; message: string }[] }, today: string): string {
  return [
    `First Pass, version ${s.settings.version || 'not named'}, ${today}`,
    `Stores: ${s.settings.stores.map((x) => SN(x)).join(', ')}`,
    ev.verdict.headline,
    ...ev.results.filter((r) => r.blocks).map((r) => `Blocker ${r.ruleId}: ${P(r.message)}`),
    ...ev.results.filter((r) => r.level === 'WARN' && r.status === 'fail').map((r) => `Warning ${r.ruleId}: ${P(r.message)}`),
  ].join(String.fromCharCode(10));
}

/** The rules that read the answer to a question. */
export const rulesAsking = (questionId: string): string[] => RULES.filter((r) => r.questions.includes(questionId)).map((r) => r.id);

/** Work items called finished that still have a pull request open. */
export function openPulls(items: { key: string; done?: boolean }[], linked: { key: string; prs: { status: string }[] }[]): string[] {
  const done = new Set(items.filter((i) => i.done).map((i) => i.key));
  return linked.filter((l) => done.has(l.key) && l.prs.some((p) => p.status.toUpperCase() === 'OPEN')).map((l) => l.key);
}

/** For the panel on a work item: the stamp of each release it is in, and the store answers its tags ask again. */
export function panelFacts(s: AppState, items: Item[], key: string, own?: Item) {
  // the work item itself wins: it may have no fix version yet, and its tags may have just changed
  const item = own ?? items.find((i) => i.key === key);
  if (!item) return null;
  // a project nobody set up gets no verdict: every rule would fail only for lack of data
  const setUp = !!s.ledger || Object.keys(s.answers).length > 0 || (s.facts.fileNames?.length ?? 0) > 0 || Object.keys(s.settings.manual ?? {}).length > 0;
  const versions = (item.versions?.length ? item.versions : [item.version]).filter(Boolean);
  const releases = setUp ? versions.map((version) => { const v = evaluate(pickVersion(s, version), items).verdict; return { version, headline: v.headline, send: v.send }; }) : [];
  const ids = [...new Set(item.tags.flatMap((t) => TAG_QUESTIONS[t as StoreImpactTag] ?? []))].filter((q) => s.settings.stores.includes(q.split('.')[0] as StoreId));
  // once it is done, only an answer given before it was finished is asked again
  const old = item.done ? new Set(staleAnswers(s.answers, [item]).map((x) => x.questionId)) : null;
  const asked = old ? ids.filter((id) => old.has(id)) : ids;
  return { setUp, releases, tags: item.tags, questions: asked.map((id) => QUESTIONS.find((q) => q.id === id)?.text ?? id), touched: ids.length, done: !!item.done };
}

/** The graph is asked by itself only when the version holds finished work: nothing else could be waiting to be merged. */
export const worthLooking = (items: { done?: boolean; version: string; versions?: string[] }[], version: string): boolean =>
  !!version && items.some((i) => i.done && (i.versions?.length ? i.versions : [i.version]).includes(version));

/** One line for each work item that made answers of a rule old, however many of them it made old. */
export interface StaleLine { key: string; tag: string; answers: number; answered?: string; finished?: string }
export function staleLines(stale: { answeredAt?: string; because: { key: string; tag: string; resolvedAt?: string } }[]): StaleLine[] {
  const out: StaleLine[] = [];
  for (const s of stale) {
    const seen = out.find((x) => x.key === s.because.key && x.tag === s.because.tag);
    if (seen) { seen.answers += 1; if (s.answeredAt && (!seen.answered || s.answeredAt < seen.answered)) seen.answered = s.answeredAt; }
    else out.push({ key: s.because.key, tag: s.because.tag, answers: 1, answered: s.answeredAt, finished: s.because.resolvedAt });
  }
  return out;
}

const shortDay = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** The two dates that make an answer old. */
export const staleWords = (line: StaleLine) => (line.answered && line.finished ? `answered ${shortDay(line.answered)}, finished ${shortDay(line.finished)}` : '');

/** Stores whose rules read no build file: their switch and the agent say so. */
export const ANSWERS_ONLY = ['pc', 'microsoft', 'itch'];
export const storeLine = (store: StoreId, rules: number) => `${SN(store)} (${rules} rules${ANSWERS_ONLY.includes(store) ? ', answers only' : ''})`;

/** The letters of the rule codes of the stores switched on, each with its store, for a key beside the stamp. */
export function codeLetters(stores: StoreId[], name: (s: StoreId) => string): { letter: string; store: string }[] {
  const takes: Partial<Record<StoreId, string>> = { apple: 'takes .ipa builds', google: 'takes .apk and .aab builds', amazon: 'takes .apk builds', microsoft: 'takes .msix builds' };
  return stores.map((s) => ({ letter: RULES.find((r) => r.store === s)!.id.replace(/\d+$/, ''), store: isPresentation() && takes[s] ? `${name(s)} (${takes[s]})` : name(s) }));
}

/** Which store each letter of a rule code stands for, for the stores switched on. */
export function codeLegend(stores: StoreId[], name: (s: StoreId) => string): string {
  const each = stores.map((s) => `${RULES.find((r) => r.store === s)!.id.replace(/\d+$/, '')} is ${name(s)}`);
  if (!each.length) return '';
  return `In a rule code, ${each.length === 1 ? each[0] : `${each.slice(0, -1).join(', ')} and ${each[each.length - 1]}`}.`;
}

/** Four counts for the strip beside the stamp, in words: one and none read as words. */
export function summaryStrip(n: { blockers: number; warnings: number; stale: number; rejections: number }): string[] {
  const say = (count: number, one: string, many: string) => (count === 0 ? `no ${many}` : `${count} ${count === 1 ? one : many}`);
  return [say(n.blockers, 'blocker', 'blockers'), say(n.warnings, 'warning', 'warnings'), say(n.stale, 'stale answer', 'stale answers'), say(n.rejections, 'past rejection', 'past rejections')];
}

// ---------- the facts file a build step writes (apps/first-pass/tools/read-build.mjs), so a build on a build machine reaches the desk ----------
const FACTS_FORMAT = 'first-pass-facts';
/** The text of the file: only the facts of one build, never the build itself. */
export const factsFileText = (name: string, facts: { ios?: IosFacts; android?: AndroidFacts; forge?: ForgeFacts }): string =>
  `${JSON.stringify({ format: FACTS_FORMAT, version: 1, name, ...facts })}\n`;

export function factsFromFile(text: string): { ok: true; name: string; facts: { ios?: IosFacts; android?: AndroidFacts; forge?: ForgeFacts } } | { ok: false; why: string } {
  let j: any;
  try { j = JSON.parse(text); } catch { return { ok: false, why: 'This file is not a facts file written by the First Pass build step: it is not JSON.' }; }
  if (!j || j.format !== FACTS_FORMAT || j.version !== 1 || typeof j.name !== 'string') return { ok: false, why: 'This file is not a facts file written by the First Pass build step.' };
  if (!j.ios && !j.android && !j.forge) return { ok: false, why: 'This facts file holds no build.' };
  const okIos = !j.ios || (j.ios.kind === 'ipa' && typeof j.ios.usageStrings === 'object' && Array.isArray(j.ios.kits));
  const okAndroid = !j.android || (j.android.kind === 'apk' && Array.isArray(j.android.permissions) && Array.isArray(j.android.kits));
  const okForge = !j.forge || typeof j.forge === 'object';
  if (!okIos || !okAndroid || !okForge) return { ok: false, why: 'This facts file does not hold facts of a build we read.' };
  return { ok: true, name: j.name.slice(0, 200), facts: { ...(j.ios ? { ios: j.ios } : {}), ...(j.android ? { android: j.android } : {}), ...(j.forge ? { forge: j.forge } : {}) } };
}
