// The Rovo actions and MCP tools. The agent proposes; this code checks, refuses or writes. A refusal is a plain sentence that
// starts with "Not saved." (a write) and reaches the chat word for word. Jira and storage come in as `Deps`, so tests can fake them.
import { findKits,
  STORE_IDS, STORE_IMPACT_TAGS, TAG_QUESTIONS, QUESTIONS, RULES, NOTE_LIMITS, noteCount, parseNotes, releaseNotesTruth, rejectionFilingProblems,
  type Rejection, type StoreId, type WorkItem,
} from '@cg/engine-first-pass';
import { toolResult } from '@cg/kit';
import { evaluate, pickVersion, type AppState } from '../static/desk/src/model';

export interface Deps {
  /** can the person who asks see this project? */
  canSee(projectKey: string): Promise<boolean>;
  /** the project the app was last opened in, or the starter it made */
  lastProject?(): Promise<string | null>;
  /** may the person edit work items there? A write needs this, seeing is not enough */
  canEdit(projectKey: string): Promise<boolean>;
  state(projectKey: string): Promise<AppState>;
  items(projectKey: string): Promise<WorkItem[]>;
  saveRejections(projectKey: string, list: Rejection[]): Promise<void>;
  /** the labels of a work item, or null when the person cannot see it */
  labelsOf(issueKey: string): Promise<string[] | null>;
  addLabels(issueKey: string, labels: string[]): Promise<void>;
  /** the words and labels of a work item, or null when the person cannot see it */
  workItem(issueKey: string): Promise<{ summary: string; description: string; labels: string[] } | null>;
  today(): string;
}

const str = (v: unknown, max = 4000) => String(v ?? '').trim().slice(0, max);
const PROJECT = /^[A-Z][A-Z0-9_]{1,14}$/;
const ISSUE = /^[A-Z][A-Z0-9_]{1,14}-\d{1,9}$/;
const no = (why: string) => `Not saved. ${why.replace(/\.?$/, '.')}`;
const cannotSee = (p: string) => `You cannot see a project with the key "${p.slice(0, 20)}"`;
/** What a read answers when it had to take another project than the one asked: the same answer, saying which. */
function told(note: string | undefined, project: string, out: string): string {
  if (!note) return out;
  try {
    const o = JSON.parse(out) as Record<string, unknown>;
    return JSON.stringify({ ...o, project, note, ...(typeof o.line === 'string' ? { line: `${note} ${o.line}` } : {}) });
  } catch { return `${note} ${out}`; }
}

/** The project to answer from: the one asked when the person can see it, else the one First Pass last opened (the agent guesses keys). */
async function pick(d: Deps, key: unknown): Promise<{ p: string; why?: string; last?: boolean } | null> {
  const asked = String(key ?? '').trim().slice(0, 20).toUpperCase();
  if (/^[A-Z][A-Z0-9_]{1,14}$/.test(asked) && (await d.canSee(asked))) return { p: asked };
  const last = (await d.lastProject?.()) ?? null;
  if (!last || !(await d.canSee(last))) return null;
  return { p: last, why: asked ? `There is no project "${asked}" that you can see.` : 'No project was named.', last: true };
}
const lastOnly = (found: { p: string; why?: string }) => `${found.why} First Pass last opened ${found.p}: say if you mean that one.`;
const note = (found: { p: string; why?: string; last?: boolean }) => (found.last ? `${found.why} This is from ${found.p}, the project First Pass last opened.` : undefined);

/** A read: the project, then the answer, with the note when the project was not the one asked. */
async function reading(d: Deps, key: unknown, body: (p: string) => string | Promise<string>): Promise<string> {
  const found = await pick(d, key);
  if (!found) return `${cannotSee(str(key))}.`;
  return told(note(found), found.p, await body(found.p));
}
const isStore = (s: string): s is StoreId => (STORE_IDS as readonly string[]).includes(s);

// ---------- the agent's four actions ----------
export async function proposeStoreImpact(d: Deps, input: { issueKey?: unknown; tags?: unknown }): Promise<string> {
  const key = str(input.issueKey, 30).toUpperCase();
  const tags = [...new Set(str(input.tags, 300).split(/[,;]+/).map((t) => t.trim().toLowerCase().replace(/\s+/g, '-')).filter(Boolean))];
  if (!tags.length) return no('Name at least one store impact tag');
  const bad = tags.filter((t) => !(STORE_IMPACT_TAGS as readonly string[]).includes(t));
  if (bad.length) return no(`${bad.map((t) => `"${t}" is not a store impact tag`).join('. ')}. The tags are: ${STORE_IMPACT_TAGS.join(', ')}`);
  const have = ISSUE.test(key) ? await d.labelsOf(key) : null;
  if (!have) return no(`You cannot see a work item with the key "${key.slice(0, 30)}"`);
  const add = tags.map((t) => `si-${t}`).filter((l) => !have.includes(l));
  if (add.length) await d.addLabels(key, add);
  return `Saved. ${key} is tagged ${tags.join(', ')}. The answers these tags touch will be asked again when it is done.`;
}

export async function fileRejection(d: Deps, input: { projectKey?: unknown; store?: unknown; ruleId?: unknown; version?: unknown; quote?: unknown; pastedText?: unknown }): Promise<string> {
  const found = await pick(d, input.projectKey);
  if (!found) return no(cannotSee(str(input.projectKey)));
  // a write never moves to another project: it says which one is known and stops
  if (found.last) return no(lastOnly(found));
  const p = found.p;
  if (!(await d.canEdit(p))) return no(`You need the right to edit work items in ${p} to file a rejection there`);
  const store = str(input.store, 20).toLowerCase();
  const ruleId = str(input.ruleId, 20).toUpperCase();
  const quote = str(input.quote, 600);
  const pastedText = str(input.pastedText, 8000);
  const problems: string[] = [];
  if (!isStore(store)) problems.push(`"${store}" is not one of the stores: ${STORE_IDS.join(', ')}`);
  if (!pastedText) problems.push('Paste the words of the rejection');
  if (!quote) problems.push('Quote the line of the rejection that cites the rule');
  problems.push(...rejectionFilingProblems({ pastedText, ruleId, quote: quote || undefined }));
  const rule = RULES.find((r) => r.id === ruleId);
  if (rule && isStore(store) && rule.store !== store) problems.push(`${ruleId} is a rule of another store (${rule.store})`);
  if (problems.length) return no(problems.join('. '));
  const s = await d.state(p);
  // one more than the highest of today, so a deleted entry never frees an id that another still holds
  const day = `r-${d.today()}-`;
  const id = `${day}${1 + Math.max(0, ...s.rejections.filter((r) => r.id.startsWith(day)).map((r) => Number(r.id.slice(day.length)) || 0))}`;
  await d.saveRejections(p, [...s.rejections, { id, store: store as StoreId, date: d.today(), version: str(input.version, 40), ruleId, reviewerWords: quote }]);
  return `Saved. The rejection is filed under rule ${ruleId} (${rule!.title}). The rule is checked again before the next release.`;
}

const PROMISE = /\b(we will|we'll|will be (ready|fixed|done|solved)|by (monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight|next week|the end of)|(on|by) \d{1,2} (january|february|march|april|may|june|july|august|september|october|november|december))\b/i;
const UNCALM = /\b(guarantee[ds]?|promise[ds]?|obviously|clearly you|you (are|were) (wrong|mistaken)|ridiculous|unacceptable|demand)\b/i;
export async function draftReviewerReply(_d: Deps, input: { ruleId?: unknown; reply?: unknown }): Promise<string> {
  const ruleId = str(input.ruleId, 20).toUpperCase();
  const reply = str(input.reply, 3000);
  const rule = RULES.find((r) => r.id === ruleId);
  if (!rule) return no(`"${ruleId}" is not a rule in the packs`);
  if (!reply) return no('Write the reply first');
  const word = (UNCALM.exec(reply) ?? PROMISE.exec(reply))?.[0];
  if (word) return no(`The reply says "${word}". A reply to a reviewer stays calm and states facts, with no promise and no blame`);
  return `Draft only. First Pass never sends it. Copy it and send it yourself.\nRule ${ruleId}: ${rule.title}\n\n${reply}`;
}

export async function checkReviewNotes(d: Deps, input: { projectKey?: unknown; store?: unknown; version?: unknown; notes?: unknown }): Promise<string> {
  return reading(d, input.projectKey, async (p) => {
    const store = str(input.store, 20).toLowerCase();
    const notes = str(input.notes, 12000);
    if (!notes) return 'There are no notes to check.';
    const version = str(input.version, 40) || (await d.state(p)).settings.version;
    const c = noteCount(notes, store);
    const limit = c.limit === undefined ? `${c.count} characters. No limit is on file for "${store}".` : `${c.count} of ${NOTE_LIMITS[store].limit} characters${c.over ? ', over the limit' : ''}.`;
    const problems = releaseNotesTruth(parseNotes(notes), await d.items(p), version);
    const lines = problems.slice(0, 20).map((x) => `- ${x.line.slice(0, 120)}: ${x.problem}`);
    return [limit, problems.length ? `Missing or not backed by a finished work item (${problems.length}):` : 'Every line names a finished work item of this version.', ...lines].join('\n');
  });
}

// ---------- the four MCP tools: answers from the code, with their source ----------
const WORDS: [string, RegExp][] = [
  ['ads', /\b(ads?|advert\w*|admob|rewarded|interstitial|banner ad)\b/i],
  ['tracking', /\b(analytics|tracking|telemetry|attribution|crash report\w*)\b/i],
  // "account" and "AI" alone mean many things (a money account, a computer player): they need the words around them
  ['sign-in', /\b(sign[ -]?in|log[ -]?in|sign[ -]?up|oauth|password|user accounts?|(create|delete|close|register)\w* (an? |my |your |the )?account|account (creation|deletion|removal|settings))\b/i],
  ['purchases', /\b(purchase\w*|subscription\w*|paywall|in[ -]app|checkout|premium)\b/i],
  ['user-content', /\b(comments?|chat|upload\w*|user content|posts?|reviews by users)\b/i],
  ['permissions', /\b(permission\w*|camera|location|microphone|contacts|notifications?|bluetooth)\b/i],
  ['ai-content', /\b(llm|generative|ai[ -](generated|chat\w*|image\w*|text|assistant|captions?|summar\w+|replies|content)|generat\w+ (text|image\w*)|chatbot|model output)\b/i],
];
/** What a change touches, read from its words and code lines. */
function readImpact(text: string): { tags: string[]; found: string[] } {
  // the lines of a change are read for what they bring in, besides the words about it
  const found: string[] = [];
  const fromCode: string[] = [];
  const KIT_TAG: Record<string, string> = { ads: 'ads', analytics: 'tracking', crash: 'tracking', login: 'sign-in' };
  for (const k of findKits(text)) { fromCode.push(KIT_TAG[k.kind]); found.push(`${/^[aeiou]/i.test(k.name) ? 'an' : 'a'} ${k.name} (${k.vendor})`); }
  for (const m of new Set([...text.matchAll(/android\.permission\.([A-Z_]+)/g)].map((x) => x[1]))) { fromCode.push('permissions'); found.push(`the permission ${m}`); }
  for (const m of new Set([...text.matchAll(/NS\w+UsageDescription/g)].map((x) => x[0]))) { fromCode.push('permissions'); found.push(`the usage text ${m}`); }
  if (/com\.android\.billingclient|\bStoreKit\b|SKProductsRequest|Product\.products\(/.test(text)) { fromCode.push('purchases'); found.push('store purchase code'); }
  return { tags: [...new Set([...WORDS.filter(([, re]) => re.test(text)).map(([t]) => t), ...fromCode])], found };
}

const questionsFor = (tags: string[]) => [...new Set(tags.flatMap((t) => TAG_QUESTIONS[t as keyof typeof TAG_QUESTIONS] ?? []))].map((id) => ({ id, text: QUESTIONS.find((q) => q.id === id)?.text ?? id }));

const KEY_IN_TEXT = /\b[A-Za-z][A-Za-z0-9_]{1,14}-\d{1,9}\b/g;
/** The work item a request is about: the key given as one, or a text that is only a key, or a short question that names one key and no change. */
function namedItem(issueKey: string, text: string): string | null {
  if (issueKey) return issueKey.toUpperCase();
  const keys = [...new Set((text.match(KEY_IN_TEXT) ?? []).map((k) => k.toUpperCase()))];
  if (keys.length !== 1) return null;
  const only = text.replace(/[\s"'.?!:]+/g, '').toUpperCase() === keys[0];
  return only || (text.length <= 200 && !readImpact(text).tags.length) ? keys[0] : null;
}

export async function storeImpactForChange(d: Deps, input: { text?: unknown; issueKey?: unknown }): Promise<string> {
  const text = str(input.text, 6000);
  const key = namedItem(str(input.issueKey, 30), text);
  if (key) {
    if (!ISSUE.test(key)) return `Not read. "${key.slice(0, 20)}" is not a work item key.`;
    const item = await d.workItem(key);
    if (!item) return `You cannot see a work item with the key "${key}".`;
    const tagged = item.labels.filter((l) => l.startsWith('si-')).map((l) => l.slice(3));
    const words = readImpact(`${item.summary}\n${item.description}`.slice(0, 6000));
    const tags = [...new Set([...tagged, ...words.tags])];
    const questions = questionsFor(tags);
    const from = tagged.length ? `Tagged on the work item: ${tagged.join(', ')}.` : 'No tag is on the work item: read from its words.';
    const line = tags.length ? `${key} "${item.summary.slice(0, 120)}" may touch ${questions.length} store answers (${tags.join(', ')}). ${from} A person checks each.` : `No store tag and no store form words on ${key} "${item.summary.slice(0, 120)}". A person still decides.`;
    return toolResult({ line, tags, found: words.found.slice(0, 20), questions }, [{ label: 'First Pass tag list' }]);
  }
  const { tags, found } = readImpact(text);
  const questions = questionsFor(tags);
  const line = tags.length ? `This change may touch ${questions.length} store answers (${tags.join(', ')}). Read from words and code lines, so a person checks each.` : 'No store form words were found in this text. A person still decides.';
  return toolResult({ line, tags, found: found.slice(0, 20), questions }, [{ label: 'First Pass tag list' }]);
}

export async function releaseReadiness(d: Deps, input: { projectKey?: unknown; version?: unknown }): Promise<string> {
  return reading(d, input.projectKey, async (p) => {
    const s = await d.state(p);
    const items = await d.items(p);
    const covered = s.settings.version;
    const asked = str(input.version, 40);
    const version = asked || covered;
    const notSetUp = `First Pass is not set up in ${p} yet. Load the starter data or pick a version with work items.`;
    // no verdict for a project that was never set up: every rule would "fail" only for lack of data
    const hasData = Object.keys(s.answers).length > 0 || (s.facts.fileNames?.length ?? 0) > 0 || Object.keys(s.settings.manual ?? {}).length > 0;
    if (!version || !hasData) return notSetUp;
    const known = items.some((i) => (i.versions?.length ? i.versions : [i.version]).includes(version)) || !!s.all.facts[version]?.fileNames?.length;
    if (!known) return asked && asked !== covered ? `First Pass has no work items and no build for version ${asked} in ${p}. Its release desk is on ${covered}.` : notSetUp;
    // each version is checked with its own build and notes; the store answers are the project's
    const view = version === covered ? s : { ...pickVersion(s, version), facts: s.all.facts[version] ?? { fileNames: [] }, notes: s.all.notes[version] ?? '' };
    const ev = evaluate(view, items);
    const blockers = ev.results.filter((r) => r.blocks).slice(0, 20).map((r) => ({ rule: r.ruleId, title: RULES.find((x) => x.id === r.ruleId)?.title ?? r.ruleId }));
    const outOfDate = ev.stale.slice(0, 20).map((x) => ({ question: QUESTIONS.find((q) => q.id === x.questionId)?.text ?? x.questionId, because: x.because.key }));
    // "Send it, but 2 answers need a re-check" already says it; a stamp that says do not send gets the sentence added
    const line = outOfDate.length && !ev.verdict.send ? `${ev.verdict.headline} ${ev.stale.length} ${ev.stale.length === 1 ? 'answer is' : 'answers are'} out of date.` : ev.verdict.headline;
    return toolResult({ line, version, blockers, outOfDate, rejectionsCheckedAgain: ev.memory.line }, [{ label: 'First Pass release desk' }]);
  });
}

export async function pastRejections(d: Deps, input: { projectKey?: unknown; store?: unknown }): Promise<string> {
  return reading(d, input.projectKey, async (p) => {
    const store = str(input.store, 20).toLowerCase();
    const all = (await d.state(p)).rejections;
    const rejections = all.filter((r) => !store || r.store === store).slice(-30).map((r) => ({ date: r.date, store: r.store, version: r.version, rule: r.ruleId, words: r.reviewerWords.slice(0, 300) }));
    return toolResult({ count: rejections.length, rejections }, [{ label: 'First Pass rejection log' }]);
  });
}

export async function declarationStatus(d: Deps, input: { projectKey?: unknown; store?: unknown }): Promise<string> {
  return reading(d, input.projectKey, async (p) => {
    const store = str(input.store, 20).toLowerCase();
    if (!isStore(store)) return `"${store}" is not one of the stores: ${STORE_IDS.join(', ')}.`;
    const s = await d.state(p);
    const mine = QUESTIONS.filter((q) => q.id.startsWith(`${store}.`));
    const unanswered = mine.filter((q) => s.answers[q.id] === undefined).map((q) => ({ id: q.id, text: q.text }));
    return toolResult({ store, total: mine.length, answered: mine.length - unanswered.length, unanswered }, [{ label: 'First Pass answer sheet' }]);
  });
}
