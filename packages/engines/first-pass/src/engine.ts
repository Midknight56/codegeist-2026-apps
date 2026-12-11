import { plural as n } from '@cg/kit';
import { RULES } from './rules';
import type { Answers, Context, Level, Rejection, Rule, RuleResult, StoreId, Verdict } from './types';

const DAY = 86_400_000;
export const READ_AGAIN_DAYS = 90;

export function isReadAgain(rule: Rule, now: Date): boolean {
  return (now.getTime() - new Date(rule.readAt).getTime()) / DAY > READ_AGAIN_DAYS;
}

export function runRule(rule: Rule, ctx: Context): RuleResult[] {
  let out;
  try {
    out = rule.check(ctx);
  } catch (e) {
    out = { status: 'cannot_tell' as const, message: `Cannot tell. The check stopped: ${(e as Error).message}` };
  }
  // "cannot tell" counts as a MUST until answered, whatever the rule's own level (plan section 5)
  const level: Level = out.status === 'cannot_tell' ? 'MUST' : (out.level ?? rule.level);
  const main: RuleResult = {
    ruleId: rule.id,
    store: rule.store,
    title: rule.title,
    level,
    status: out.status,
    message: out.message,
    source: rule.source,
    readAt: rule.readAt,
    readAgain: isReadAgain(rule, ctx.now),
    // "cannot tell" counts as a MUST until answered
    blocks: level === 'MUST' && (out.status === 'fail' || out.status === 'cannot_tell'),
    ...('say' in out && out.say ? { say: true } : {}),
  };
  if (!out.alsoWarn) return [main];
  return [main, { ...main, level: out.alsoLevel ?? 'WARN', status: 'fail', message: out.alsoWarn, blocks: false, secondary: true }];
}

export function runPacks(ctx: Context, stores: StoreId[], rejections: Rejection[] = [], rules: Rule[] = RULES): RuleResult[] {
  const on = new Set(stores);
  const results = rules.filter((r) => on.has(r.store)).flatMap((r) => runRule(r, ctx));
  for (const res of results) {
    const before = rejections.filter((x) => x.ruleId === res.ruleId);
    if (before.length && !res.secondary) res.failedBefore = before;
  }
  return results;
}


/** `stale` is the number of answers that went out of date: they do not block, but "Send it" says so beside them. */
export function verdict(results: RuleResult[], stale = 0): Verdict {
  const blockers = results.filter((r) => r.blocks).length;
  const warnings = results.filter((r) => r.level === 'WARN' && r.status === 'fail').length;
  const send = blockers === 0;
  const sendWords = stale > 0 ? `Send it, check ${n(stale, 'answer')} first.` : 'Send it.';
  const headline = send
    ? `${sendWords} ${n(blockers, 'blocker')}. ${n(warnings, 'warning')}.`
    : `Do not send. ${n(blockers, 'thing')} would fail review. ${n(warnings, 'warning')}.`;
  return { send, blockers, warnings, stale, headline };
}

// ---------- rejection memory ----------
export interface RejectionLine {
  rejection: Rejection;
  checkedAgain: boolean;
  now?: RuleResult['status'] | 'warn';
  message?: string;
}
export function rejectionMemory(rejections: Rejection[], results: RuleResult[]): { line: string; items: RejectionLine[]; again: number; total: number } {
  const items: RejectionLine[] = rejections.map((rej) => {
    // the main result of the rule, not its extra warning. A skipped or "cannot tell" result was not checked again.
    const res = results.find((r) => r.ruleId === rej.ruleId && !r.secondary);
    const checked = !!res && res.status !== 'skip' && res.status !== 'cannot_tell';
    // a rule that only warns is not a failure now
    const now = res?.status === 'fail' && res.level === 'WARN' ? ('warn' as const) : res?.status;
    return { rejection: rej, checkedAgain: checked, now, message: res?.message };
  });
  const again = items.filter((i) => i.checkedAgain).length;
  return { line: `Rules you failed before: ${again} of ${rejections.length} checked again.`, items, again, total: rejections.length };
}

// ---------- stale answers ----------
export const STORE_IMPACT_TAGS = ['ads', 'tracking', 'sign-in', 'purchases', 'user-content', 'permissions', 'ai-content'] as const;
export type StoreImpactTag = (typeof STORE_IMPACT_TAGS)[number];

/** Which questions a tagged change can make stale. */
export const TAG_QUESTIONS: Record<StoreImpactTag, string[]> = {
  ads: ['google.dataFormAds', 'google.dataFormAnswered'],
  tracking: ['google.dataFormAnalytics', 'google.dataFormAds'],
  'sign-in': ['apple.hasLogin', 'apple.demoLogin', 'apple.thirdPartyLogin', 'apple.appleLogin', 'apple.accountCreation', 'apple.accountDeletion', 'google.accountCreation', 'google.deletionInApp', 'google.deletionUrl'],
  purchases: ['apple.hasSubscriptions', 'apple.paywallLinks', 'microsoft.hasPurchases', 'microsoft.usesStorePurchaseApi'],
  'user-content': ['apple.userContent', 'apple.reportControl', 'apple.blockControl', 'apple.contactLink'],
  permissions: ['headset.permissionsNeeded'],
  'ai-content': ['pc.aiShipped', 'pc.aiShippedDetail', 'pc.liveModel', 'pc.guardrailText', 'itch.usesAi', 'itch.aiTagOn', 'itch.description'],
};

/** The versions a work item is in: all of them when the reader kept them, else its first. */
const versionsOf = (i: { version: string; versions?: string[] }) => (i.versions?.length ? i.versions : [i.version]);
export interface WorkItem {
  /** every fix version of the work item */
  versions?: string[];
  key: string;
  summary: string;
  tags: string[];
  /** workflow category: only Done items can make an answer stale */
  done: boolean;
  /** ISO time the item was resolved */
  resolvedAt?: string;
  /** the version the item is in */
  version: string;
}
export interface StaleAnswer {
  questionId: string;
  answeredAt: string;
  because: { key: string; tag: string; resolvedAt: string };
}

export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => v.trim().replace(/^\D+/, '').split('.').map((x) => parseInt(x, 10) || 0);
  const pa = parts(a);
  const pb = parts(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

/**
 * An answer is stale when a Done work item in the same or a later version than the answer
 * carries a tag that maps to the answer's question, and the item was resolved after the answer was given.
 */
export function staleAnswers(answers: Answers, items: WorkItem[]): StaleAnswer[] {
  const out: StaleAnswer[] = [];
  for (const [qid, ans] of Object.entries(answers)) {
    if (!ans) continue;
    const answeredAt = new Date(ans.answeredAt).getTime();
    let hit: StaleAnswer | undefined;
    for (const it of items) {
      if (!it.done || !it.resolvedAt) continue;
      if (ans.version && versionsOf(it).every((v) => compareVersions(v, ans.version as string) < 0)) continue;
      if (new Date(it.resolvedAt).getTime() <= answeredAt) continue;
      const tag = it.tags.find((t) => (TAG_QUESTIONS[t as StoreImpactTag] ?? []).includes(qid));
      // the most recently resolved item is the one named
      if (tag && (!hit || new Date(it.resolvedAt).getTime() > new Date(hit.because.resolvedAt).getTime())) {
        hit = { questionId: qid, answeredAt: ans.answeredAt, because: { key: it.key, tag, resolvedAt: it.resolvedAt } };
      }
    }
    if (hit) out.push(hit);
  }
  return out;
}

// ---------- release notes truth ----------
export interface NoteLine {
  text: string;
  /** every work item key written on the line */
  keys: string[];
}
export interface NoteProblem {
  line: string;
  problem: string;
}

const KEY_RE = /\b([A-Z][A-Z0-9_]+-\d+)\b/g;

export function parseNotes(text: string): NoteLine[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*[-*•]\s*/, '').trim())
    .filter(Boolean)
    .map((l) => ({ text: l, keys: [...l.matchAll(KEY_RE)].map((m) => m[1]) }));
}

/** Each line of "what's new" must link to a Done work item in this version. */
export function releaseNotesTruth(lines: NoteLine[], items: WorkItem[], version: string): NoteProblem[] {
  const out: NoteProblem[] = [];
  for (const l of lines) {
    if (!l.keys.length) {
      out.push({ line: l.text, problem: 'No work item is named on this line.' });
      continue;
    }
    for (const key of l.keys) {
      const it = items.find((i) => i.key === key);
      if (!it) out.push({ line: l.text, problem: `${key} was not found.` });
      else if (!versionsOf(it).includes(version)) out.push({ line: l.text, problem: `${key} is in version ${versionsOf(it).join(' and ')}, not ${version}.` });
      else if (!it.done) out.push({ line: l.text, problem: `${key} is not Done.` });
    }
  }
  return out;
}

export const NOTE_LIMITS: Record<string, { limit: number; source: string }> = {
  // Both read on the stores' own help pages on 8 Dec 2026.
  apple: { limit: 4000, source: 'https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information' },
  google: { limit: 500, source: 'https://support.google.com/googleplay/android-developer/answer/9859348' },
};

export function noteCount(text: string, store: string): { count: number; limit?: number; over: boolean } {
  const lim = NOTE_LIMITS[store]?.limit;
  return { count: [...text].length, limit: lim, over: lim !== undefined && [...text].length > lim };
}

// ---------- filing a rejection: the checks a Rovo action runs before it writes ----------
export interface FilingInput { pastedText: string; ruleId: string; quote?: string }
/** Returns the reasons a rejection may not be filed. An empty list means it may. Quotes must be in the pasted text. */
export function rejectionFilingProblems(input: FilingInput, rules: Rule[] = RULES): string[] {
  const out: string[] = [];
  if (!rules.some((r) => r.id === input.ruleId)) out.push(`"${input.ruleId}" is not a rule in the packs`);
  if (input.quote !== undefined) {
    const norm = (t: string) => t.replace(/\s+/g, ' ').trim().toLowerCase();
    if (!norm(input.quote) || !norm(input.pastedText).includes(norm(input.quote))) out.push('The quoted line is not in the pasted text');
  }
  return out;
}
