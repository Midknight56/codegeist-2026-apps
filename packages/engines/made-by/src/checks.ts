import { unknownNumbers } from '@cg/kit';
import { countsAsAi, everAi, isPlaceholder, noAiClaimAllowed, unknownOrigin } from './origins';
import { kindCounts, NO_SHIP_SENTENCE, releaseScope, shippedAi, type StatementOptions } from './statements';
import { ORIGINS, type GameRecord } from './types';

export type CheckResult = { ok: true } | { ok: false; reasons: string[] };

const NO_AI_PATTERNS = [
  /\b(?:no|without|zero|0)\s+(?:any\s+)?(?:gen(?:erative)?[\s-]+)?ai\b/i,
  /\bai[\s-]free\b/i,
  /\bnone of\b[^.]{0,60}\bai\b/i,
  /\bnot made with ai\b/i,
  /\b(?:did\s+not|didn't|never)\s+use\s+(?:any\s+)?(?:gen(?:erative)?[\s-]+)?ai\b/i,
  /\bno\b[^.]{0,40}\b(?:made|created|generated|produced)\s+(?:or\s+edited\s+)?with\s+(?:gen(?:erative)?\s+)?ai\b/i,
];

/**
 * Does the text say there is no AI? The fixed sentence "No content made with AI ships in this game." is true only
 * when nothing made with AI ships, so the caller says whether it may stand (`allowFixed`).
 */
export function saysNoAi(text: string, allowFixed = false): boolean {
  // the app's own words about unknown origins say a "no AI" statement cannot be written: that is not such a statement
  const t = (allowFixed ? text.split(NO_SHIP_SENTENCE).join('') : text).split('so a statement that no AI was used cannot be written').join('');
  return NO_AI_PATTERNS.some((re) => re.test(t)) || t.split(/[.!?;\n]+/).some(deniesAi);
}

// The patterns above are the common wordings. A sentence that says the same in other words is caught by its parts: a "not" word beside a
// word for AI, or a claim that people made all of it. A sentence about the rest ("no other asset used AI") is left to the counts.
const NOT_WORD = /\b(?:no|not|never|nothing|none|without|zero|neither|nor|avoided|refused|rejected|shunned|stayed away)\b|n['\u2019]t\b|\bkept\b[^,]*\bout\b/i;
const AI_WORD = /\bai\b|\bartificial intelligence\b|\bmachines?\b|\bgenerat(?:ed|ive|ion)\b/i;
const THE_REST = /\b(?:other|others|rest|else|remaining)\b/i;
const ALL_WORD = /\b(?:all|every|everything|each|only|entirely|purely|wholly|completely|whole|start to finish)\b/i;
const BY_PEOPLE = /\bby (?:hand|people|humans|our (?:team|artists|people|staff))\b|\bwork of our (?:team|artists|people|staff)\b|\bhumans? (?:made|drew|wrote|crafted|painted|created)\b|\bhand[\s-]?(?:made|crafted|drawn|painted)\b|\breal (?:people|actors|musicians|artists)\b|\bonly people\b/i;

function deniesAi(sentence: string): boolean {
  // "Pre-generated AI content: none" and "Live-generated AI content: none" are the store form's own two headings. A false "none" under the
  // first is still refused, because the kinds that ship with AI are then left out.
  if (THE_REST.test(sentence) || /^\s*(?:pre|live)[\s-]generated ai content\b/i.test(sentence)) return false;
  if (NOT_WORD.test(sentence) && AI_WORD.test(sentence)) return true;
  if (/\bhuman[\s-]?only\b|\b(?:pure|100%) human\b|\bhuman craft\b|\bhand[\s-]?made from\b|\bno algorithm (?:touched|made|drew|wrote)\b/i.test(sentence)) return true;
  return ALL_WORD.test(sentence) && BY_PEOPLE.test(sentence);
}

const KIND_WORDS: Record<string, RegExp> = {
  art: /\bart/i, sound: /\bsound|\baudio|\bmusic/i, narrative: /\bnarrative|\bstory|\bwriting|\btext/i,
  localization: /\blocali[sz]ation|\btranslation/i, other: /\bother\b/i,
};

const nums = (s: string) => (s.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
const KIND_ORDER = ['art', 'sound', 'narrative', 'localization', 'other'] as const;
// every word a kind goes by, so a count cannot move to another kind under another name
const KIND_NAMES = 'art|artworks?|sounds?|audio|music|narrative|story|writing|text|locali[sz]ation|translations?|other';
const PAIR_BEFORE = new RegExp(`(\\d+)\\s+(?:(?:pieces?|items?|assets?)\\s+of\\s+)?(?:(?!(?:and|or|of)\\b)[a-z-]+\\s+){0,2}?(${KIND_NAMES})\\b`, 'gi');
const PAIR_AFTER = new RegExp(`\\b(${KIND_NAMES})\\s*(?:[:=(\\[]|-\\s)\\s*(\\d+)\\b`, 'gi');
/** a claim that people made it all, with no number to check */
const ALL_BY_HAND = /\b(?:all|entirely|purely|completely|wholly|100%)\b[^.]{0,60}\b(?:hand[\s-]?made|by hand|human[\s-]made|made by (?:people|humans))\b|\b(?:purely|entirely|completely|wholly) (?:hand[\s-]?made|human)/i;
const kindOfWord = (w: string): string => (/^art/.test(w) ? 'art' : /^(sound|audio|music)/.test(w) ? 'sound' : /^(narrative|story|writing|text)/.test(w) ? 'narrative' : /^(locali|translation)/.test(w) ? 'localization' : 'other');

/**
 * The numbers a statement may hold. Only counts of AI assets that belong to this kind of statement, and only positive ones:
 * a zero is allowed only when nothing was made with AI. A store or indie page text holds the shipped counts only.
 */
function allowedNumbers(kind: 'store' | 'itch' | 'award', record: GameRecord, build: string, opts: StatementOptions): number[] {
  const ai = shippedAi(record, { ...opts, build });
  const inIt = releaseScope(record, build);
  const kinds = kindCounts(ai);
  const out: number[] = [];
  const add = (n: number) => { if (n > 0) out.push(n); };
  add(ai.length);
  for (const v of Object.values(kinds)) add(v);
  if (kind === 'award') {
    add(ai.filter((a) => a.kind === 'code').length);
    add(record.assets.filter((a) => countsAsAi(a) && inIt(a) && a.ships === 'behind').length);
    const perBuild = new Map<string, number>();
    for (const a of record.assets) if (isPlaceholder(a) && everAi(a) && a.removedInBuild && !inIt(a)) perBuild.set(a.removedInBuild, (perBuild.get(a.removedInBuild) ?? 0) + 1);
    for (const [b, c] of perBuild) { add(c); out.push(...nums(b)); }
    const dropped = new Map<string, number>();
    for (const a of record.assets) if (!isPlaceholder(a) && countsAsAi(a) && a.removedInBuild && !inIt(a)) dropped.set(a.removedInBuild, (dropped.get(a.removedInBuild) ?? 0) + 1);
    for (const [b, c] of dropped) { add(c); out.push(...nums(b)); }
    add(record.assets.filter((a) => isPlaceholder(a) && everAi(a) && inIt(a)).length);
    add(record.assets.filter((a) => !isPlaceholder(a) && !countsAsAi(a) && everAi(a)).length);
    add(record.assets.filter((a) => unknownOrigin(a)).length);
    out.push(...nums(build));
    for (const b of record.builds) out.push(...nums(b.name));
  }
  if (out.length === 0 || (kind !== 'award' && ai.length === 0)) out.push(0);
  return out;
}

/** The checks of `save_statement`: no false "no AI", every count from the record and beside its own kind, no kind left out. */
export function checkStatementText(kind: 'store' | 'itch' | 'award', text: string, record: GameRecord, build: string, opts: StatementOptions = {}): CheckResult {
  const reasons: string[] = [];
  const ai = shippedAi(record, { ...opts, build });
  const inIt = releaseScope(record, build);
  const kinds = kindCounts(ai);
  const allowFixed = kind !== 'award' && ai.length === 0;
  if (saysNoAi(text, allowFixed) && !noAiClaimAllowed(record)) {
    reasons.push('The text says there is no AI, but the record holds AI content');
  }
  if (ALL_BY_HAND.test(text) && !noAiClaimAllowed(record)) reasons.push('The text says everything was made by hand, but the record holds AI content');
  for (const x of unknownNumbers(text, allowedNumbers(kind, record, build, opts))) reasons.push(`The text says ${x}, which is not a count in the record`);
  // a number beside a kind word is the count of that kind
  const pairs: [string, number][] = [];
  for (const m of text.matchAll(PAIR_BEFORE)) pairs.push([kindOfWord(m[2].toLowerCase()), Number(m[1])]);
  for (const m of text.matchAll(PAIR_AFTER)) pairs.push([kindOfWord(m[1].toLowerCase()), Number(m[2])]);
  for (const [k, n] of pairs) {
    const want = kinds[k as keyof typeof kinds] ?? 0;
    if (n !== want) reasons.push(`The text says ${n} ${k}, but the record says ${want}`);
  }
  // no kind that ships with AI is left out, in any kind of statement
  for (const k of KIND_ORDER) if (kinds[k] > 0 && !KIND_WORDS[k].test(text)) reasons.push(`The text leaves out ${k}, which ships with AI content`);
  if (kind === 'award' && !noAiClaimAllowed(record)) {
    const code = ai.filter((a) => a.kind === 'code').length;
    if (code > 0 && !/\bcode\b/i.test(text)) reasons.push('The text leaves out code, which ships with AI content');
    const behind = record.assets.some((a) => countsAsAi(a) && inIt(a) && a.ships === 'behind');
    if (behind && !/behind the scenes/i.test(text)) reasons.push('The text leaves out the assets used behind the scenes');
    const placeholders = record.assets.some((a) => isPlaceholder(a) && everAi(a));
    if (placeholders && !/placeholder/i.test(text)) reasons.push('The text leaves out the AI placeholders');
    if (record.assets.some((a) => !isPlaceholder(a) && countsAsAi(a) && a.removedInBuild && !inIt(a)) && !/removed|dropped/i.test(text)) reasons.push('The text leaves out the AI assets removed from the game');
    if (record.assets.some((a) => !isPlaceholder(a) && !countsAsAi(a) && everAi(a)) && !/changed|replaced/i.test(text)) reasons.push('The text leaves out the assets that began with AI content');
    if (record.assets.some((a) => unknownOrigin(a)) && !/no recorded origin|unknown origin|origin is not known/i.test(text)) reasons.push('The text leaves out the assets with no recorded origin');
  }
  return reasons.length ? { ok: false, reasons } : { ok: true };
}

/** A rewritten text is checked again each time it is shown, so a change of the record cannot leave it standing. */
export function staleReasons(kind: 'store' | 'itch' | 'award', text: string, record: GameRecord, build: string): string[] {
  const r = checkStatementText(kind, text, record, build);
  return r.ok ? [] : r.reasons;
}

export function checkOrigin(origin: string): string | null {
  return (ORIGINS as string[]).includes(origin) ? null : `"${origin}" is not an origin the record knows. Use handmade, bought, edited-ai, made-ai or algorithm, and mark a placeholder with its own switch`;
}

export function checkRole(role: string, roleList: string[]): string | null {
  return roleList.some((r) => r.toLowerCase() === role.trim().toLowerCase()) ? null : `"${role}" is not in the studio's role list`;
}
