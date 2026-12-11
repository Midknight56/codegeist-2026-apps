import type { Ledger, LedgerItem, Section } from './types';

export interface Failure {
  sentence: string;
  reason: string;
}
export interface Hint {
  sentence: string;
  hint: string;
}
export interface CheckResult {
  ok: boolean;
  failures: Failure[];
  /** Passes the check, but is worth a second look. Never blocks anything. */
  hints?: Hint[];
  /** Passes: the item, the verb and the numbers hold. It also says details no record holds, which stay the writer's own. */
  linked?: string[];
}

const MARK = /\[([^\]]*)\]/g;
const LEADING_MARKS = /^(?:\[[^\]]*\]\s*)+/;
const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/;
/** Short forms that never end a sentence. "etc.", "Inc." and "Ltd." often do, so they are left to end one. */
const NOT_AN_END = /(?:^|[\s(])(?:e\.g|i\.e|vs|cf|Dr|Mr|Mrs|Ms|Prof)\.$/;

/**
 * The pieces of a line, cut after each full stop, question mark or exclamation mark. A full stop with no space after it also cuts, so a
 * claim cannot hide against the next one ("rewrite.I fixed"), unless it sits inside a name: "IPC.Client", "sun.misc.Signal", ".NET".
 */
function cut(line: string): string[] {
  const out: string[] = [];
  let from = 0;
  for (const m of line.matchAll(/(?<=[.!?])(?:\s+|(?=[A-Z]))/g)) {
    if (m[0] === '') {
      const word = (line.slice(0, m.index).match(/\S*$/)![0]).slice(0, -1);
      if (word === '' || /[.\d_A-Z(]/.test(word)) continue;
    }
    out.push(line.slice(from, m.index));
    from = m.index! + m[0].length;
  }
  out.push(line.slice(from));
  return out;
}

/**
 * Sentences. Each line, each bullet, and each run that ends with a full stop is a sentence of its own, so a claim cannot borrow the
 * proof mark of the line beside it. A proof mark may stand before or after the full stop; a mark that starts a chunk
 * belongs to the sentence before it on the same line.
 */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  for (const rawLine of text.split(/\r?\n+/)) {
    const line = rawLine.replace(BULLET, '').trim();
    if (!line) continue;
    const chunks: string[] = [];
    for (const part of cut(line).filter((c) => c.length > 0)) {
      if (chunks.length && NOT_AN_END.test(chunks[chunks.length - 1])) chunks[chunks.length - 1] += ` ${part}`;
      else chunks.push(part);
    }
    const lineOut: string[] = [];
    for (const chunk of chunks) {
      let rest = chunk;
      if (lineOut.length > 0) {
        const m = rest.match(LEADING_MARKS);
        if (m) {
          lineOut[lineOut.length - 1] += ' ' + m[0].trim();
          rest = rest.slice(m[0].length).trim();
        }
      }
      if (rest) lineOut.push(rest);
    }
    out.push(...lineOut);
  }
  return out;
}

/** The ledger ids named in a sentence's marks: [PG-212] gives "PG-212", [page 81] gives "page:81". */
export function marksIn(sentence: string): string[] {
  const out: string[] = [];
  for (const m of sentence.matchAll(MARK)) {
    for (const raw of m[1].split(',')) {
      const t = raw.trim();
      if (!t) continue;
      const page = t.match(/^pages?\s+(\d+)$/i);
      if (page) out.push(`page:${page[1]}`);
      else if (/^[A-Za-z][A-Za-z0-9_]*-\d+$/.test(t)) out.push(t.toUpperCase());
      else out.push(t);
    }
  }
  return out;
}

const shown = (id: string) => (id.startsWith('page:') ? `page ${id.slice(5)}` : id);
const stripMarks = (s: string) => s.replace(MARK, ' ');

const MONTHS = new Set(['jan', 'january', 'feb', 'february', 'mar', 'march', 'apr', 'april', 'may', 'jun', 'june', 'jul', 'july', 'aug', 'august', 'sep', 'sept', 'september', 'oct', 'october', 'nov', 'november', 'dec', 'december']);
const YEAR_LEAD = new Set(['in', 'since', 'during', 'of', 'by', 'until', 'from', 'before', 'after', 'through', 'year']);
const SCALE = new Set(['k', 'm', 'bn', 'thousand', 'million', 'billion', 'hundred']);

type CountKey = 'items' | 'reviews' | 'noCount' | 'points' | 'pages' | 'hours' | 'days' | 'goals' | 'teams' | 'steps' | 'worklogs';

/** What a number may be counting, by the word that follows it. */
function nounOf(w1: string | undefined, w2: string | undefined): CountKey | null {
  if (!w1) return null;
  // The graph counts pull requests. How many of them were reviews is not known, so "N reviews" is never a count.
  if (/^(prs?|pull)$/.test(w1)) return 'reviews';
  if (/^reviews?$/.test(w1)) return 'noCount';
  if (/^points?$/.test(w1) || (w1 === 'story' && !!w2 && /^points?$/.test(w2))) return 'points';
  if (/^pages?$/.test(w1)) return 'pages';
  if (/^(hours?|hrs?|h)$/.test(w1)) return 'hours';
  if (/^days?$/.test(w1)) return 'days';
  if (/^goals?$/.test(w1)) return 'goals';
  if (/^teams?$/.test(w1)) return 'teams';
  if (/^(steps?|moves|transitions?)$/.test(w1)) return 'steps';
  if (/^(worklogs?|logs)$/.test(w1)) return 'worklogs';
  if (w1 === 'work' && w2 && /^items?$/.test(w2)) return 'items';
  if (/^(things?|items?|tickets?|issues?|tasks?|stories|story|bugs?|epics?|requests?)$/.test(w1)) return 'items';
  return null;
}

/**
 * The verb that says which count a number is. "I finished 187 things" is the finished count; the touched count is not the same thing,
 * so the two are never pooled. Each group names one count of the ledger.
 */
const ITEM_VERBS: [RegExp, 'finished' | 'given' | 'reported' | 'touched' | 'helped' | 'loggedItems'][] = [
  [/^(finish\w*|complet\w*|ship\w*|clos\w*|deliver\w*|resolv\w*|done)$/, 'finished'],
  [/^(assign\w*|given|gave)$/, 'given'],
  [/^(report\w*|fil(ed|ing)|rais\w*|open(ed|ing)?)$/, 'reported'],
  [/^(touch\w*|work(ed|ing)?|updat\w*|edit\w*|chang\w*)$/, 'touched'],
  [/^(help\w*|comment\w*|support\w*)$/, 'helped'],
  [/^(logg\w*|log)$/, 'loggedItems'],
];
const PAGE_VERBS: [RegExp, 'pagesWritten' | 'pagesImproved'][] = [
  [/^(wrote|writ\w*|creat\w*|publish\w*|author\w*|draft\w*)$/, 'pagesWritten'],
  [/^(improv\w*|edit\w*|updat\w*|revis\w*|rewr\w*|polish\w*)$/, 'pagesImproved'],
];

/** The verb near a number: up to four words before it, else up to three words after the counted noun. Returns the first group that matches. */
function verbNear<T extends string>(before: string[], after: string[], table: [RegExp, T][]): T | null {
  const pick = (words: string[]) => { for (const w of words) for (const [re, key] of table) if (re.test(w)) return key; return null; };
  return pick(before.slice(-4).reverse()) ?? pick(after.slice(0, 3));
}

/** The numbers a count of this kind may be, from the ledger and from the items the sentence marks. */
function allowedFor(key: CountKey, ledger: Ledger, ids: string[], before: string[], after: string[]): number[] {
  const c = ledger.counts;
  switch (key) {
    case 'items': {
      const v = verbNear(before, after, ITEM_VERBS);
      return v ? [c[v], ids.length] : [ids.length];
    }
    case 'reviews': return [c.reviews];
    case 'noCount': return [];
    case 'points': return ledger.sizeMode === 'points' ? ids.flatMap((id) => { const it = ledger.items.find((i) => i.id === id); return it?.sizeKnown ? [it.size] : []; }) : [];
    case 'pages': {
      const v = verbNear(before, after, PAGE_VERBS);
      return v ? [c[v]] : [];
    }
    case 'hours': return [c.loggedHours];
    case 'days': return ledger.sizeMode && ledger.sizeMode !== 'days' ? [] : ids.flatMap((id) => { const it = ledger.items.find((i) => i.id === id); return it?.sizeKnown ? [it.size, Math.round(it.size), Math.round(it.size * 10) / 10] : []; });
    case 'goals': return [c.goals];
    case 'teams': return [c.teams];
    case 'steps': return [c.steps];
    case 'worklogs': return [c.loggedItems];
  }
}

const SHORT_TAG = /^(q|h|v|fy|p|s|t|w|sp)$/i;
const OWN_FIGURE = /\(my figure\)/gi;
const NAME_BEFORE = /\b(?:HTTP|Node(?:\.js)?|Java|Python|PHP|Ruby|Angular|React|Vue|iOS|Android|Windows|TLS|OAuth|ISO|RFC|version|release|sprint)\s*$/i;
/** "I finished", "I also delivered", or a bullet that opens with "Delivered": a claim to have finished the work. "I helped finish" is not. */
const FINISH_CLAIM = /(?:\bI(?:\s+(?:also|then|have|had))?|^\W*(?:Successfully\s+)?)\s*\b(?:finished|completed|shipped|delivered|closed|resolved)\b/i;
/** "I led", "I built": a claim that the work was theirs. It needs work they finished or were given, not one they only commented on. */
const CLAIM_VERBS = 'led|built|architected|owned|launched|implemented|migrated|designed|managed|drove|headed|spearheaded|directed|created|developed|established|founded|introduced';
const OWN_CLAIM = new RegExp(`(?:\\bI(?:\\s+(?:also|then|have|had))?|^\\W*(?:Successfully\\s+)?)\\s*\\b(?:${CLAIM_VERBS})\\b`, 'i');
/** "I led", "I managed", "I drove": a claim about other people following. No work item holds that, whatever its title says. */
const LEAD_CLAIM = /(?:\bI(?:\s+(?:also|then|have|had))?|^\W*(?:Successfully\s+)?)\s*\b(?:led|headed|spearheaded|directed|drove|managed(?!\s+to\b))\b/i;
/** The person's own words about the work. Every reader sees the mark, as with "(my figure)". */
const OWN_WORDS = /\(my words\)/i;
/**
 * Words that name no thing: small words, words that point back, times, and the doing words. "I built it" rests on the cited work.
 * "I led the plan", "the rollout" or "this project" name a thing, so the title has to show it.
 */
const POINTING = new Set((
  'the and but for with from into onto this that these those its them they their our his her him she you your whole entire own new first last later ' +
  'all both each every some most more much other also then than just very well successfully again already end out off over about after before during ' +
  'while through under until since when where which what who how done together across within without not myself yes was were are been being have has had ' +
  'finished completed delivered shipped closed resolved helped saw took made year years month months week weeks quarter day days time today ' +
  'january february march april may june july august september october november december my words figure'
).split(' ').concat(CLAIM_VERBS.split('|')));
const named = (s: string) => (s.toLowerCase().match(/\p{L}{3,}/gu) ?? []).filter((w) => !POINTING.has(w));
/** A word with its ending off, so "invoicing" meets "invoice" and "planning" meets "plan", while "billboard" never meets "billing". */
function stem(word: string): string {
  let s = word;
  const cut = (n: number) => { s = s.slice(0, -n); };
  if (s.length > 5 && s.endsWith('ing')) { cut(3); if (/([bgmnprt])\1$/.test(s)) cut(1); }
  else if (s.length > 4 && s.endsWith('ies')) s = `${s.slice(0, -3)}y`;
  else if (s.length > 4 && s.endsWith('ed')) { cut(2); if (/([bgmnprt])\1$/.test(s)) cut(1); }
  else if (s.length > 4 && s.endsWith('es')) cut(2);
  else if (s.length > 3 && s.endsWith('s') && !s.endsWith('ss')) cut(1);
  if (s.length > 5 && s.endsWith('ion')) cut(3);
  if (s.length > 3 && s.endsWith('e')) cut(1);
  return s;
}

/** Things made on the way to finishing an item. Its title need not name them, so they are not refused; "made it" is still marked. */
const ON_THE_WAY = new Set('test tests dtest ticket tickets issue issues subtask subtasks patch patches branch script scripts request requests pull comment jira bug bugs'.split(' '));

/** The cited item whose title shows nothing of what the sentence claims, or null when the claim can be seen in the work. */
function unseenClaim(said: string, marked: LedgerItem[]): LedgerItem | null {
  const claimed = named(said);
  // Or another item named by its number: the claim is about that one.
  if (claimed.some((w) => ON_THE_WAY.has(w)) || /\b[A-Z][A-Z0-9]+-\d+\b/.test(said)) return null;
  const works = marked.filter((i) => i.source !== 'graph');
  if (claimed.length === 0 || works.length === 0) return null;
  const titles = new Set(works.flatMap((i) => (i.title.toLowerCase().match(/\p{L}{3,}/gu) ?? []).map(stem)));
  return claimed.some((w) => titles.has(stem(w))) ? null : works[0];
}
/** Words about size, effect or doing it alone. No count, date or title in the ledger can show them unless a title says them. */
const BIGGER = /\b(single[- ]?handedly|by myself|on my own|(?:company|organi[sz]ation)[- ]wide|massive(?:ly)?|huge(?:ly)?|significantly|dramatically|flawless(?:ly)?|mission[- ]critical|critical|world[- ]class)\b/i;
const flat = (s: string) => s.toLowerCase().replace(/[- ]+/g, ' ');

/** The word that makes the work sound bigger, when the title of nothing cited says it. */
function biggerWord(said: string, marked: LedgerItem[]): string | null {
  const word = said.match(BIGGER)?.[1];
  return word && !marked.some((i) => flat(i.title).includes(flat(word))) ? word.toLowerCase() : null;
}

/** A page proves that something was written, so it can stand behind finishing a thing that is written. */
const WRITTEN_THING = /\b(?:pages?|guides?|docs?|documents?|documentation|runbooks?|plans?|articles?|handbooks?|reports?|write[- ]?ups?|notes?|proposals?|policy|policies)\b/i;

const UNITS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const TEENS = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SPELLED = new RegExp(`\\b(?:(${TENS.join('|')})(?:[ -](${UNITS.join('|')}))?|(${TEENS.join('|')}|${UNITS.slice(1).join('|')}))\\b(?=\\s+([A-Za-z]+)(?:\\s+([A-Za-z]+))?)`, 'gi');

/** "twelve things" is read as "12 things". Only before something that is counted, so "two of us" stays as written. "one" stays too. */
function figures(text: string): string {
  return text.replace(SPELLED, (whole, ten: string | undefined, unit: string | undefined, small: string | undefined, w1: string, w2: string | undefined) => {
    if (!nounOf(w1.toLowerCase(), w2?.toLowerCase())) return whole;
    const n = ten ? (TENS.indexOf(ten.toLowerCase()) + 2) * 10 + (unit ? UNITS.indexOf(unit.toLowerCase()) + 1 : 0)
      : TEENS.includes(small!.toLowerCase()) ? TEENS.indexOf(small!.toLowerCase()) + 10 : UNITS.indexOf(small!.toLowerCase()) + 1;
    return String(n);
  });
}
/** A sentence about what is still to come: it may say how many, as long as it counts nothing the ledger counts. */
const A_PLAN = /\b(?:want to|plan to|aim to|hope to|intend to|going to|would like to|will)\b/i;

/** Where each number marked "(my figure)" starts: the last number before each mark, so one mark covers one figure. */
function ownFigures(text: string): Set<number> {
  const out = new Set<number>();
  for (const mark of text.matchAll(OWN_FIGURE)) {
    const before = [...text.slice(0, mark.index).matchAll(/\d[\d,]*(?:\.\d+)?/g)].pop();
    if (before) out.add(before.index!);
  }
  return out;
}
const CURRENCY = /^(USD|EUR|GBP|CAD|AUD|CHF|INR|JPY)/;

/**
 * Whether the digits at this place belong to a name and count nothing: a reference ("#6716"), an item number written out in the text
 * ("KAFKA-18622"), a file or class name ("solr-10.adoc", "StandardS3Service"), or a version ("3.0.0", "2.x", "4.0 -> trunk").
 */
function partOfAName(text: string, idx: number, raw: string): boolean {
  const before = text.slice(0, idx);
  const rest = text.slice(idx + raw.length);
  const head = before.match(/\S*$/)![0];
  const tail = rest.match(/^\S*/)![0];
  if (/^[$€£]/.test(head) || CURRENCY.test(head)) return false;
  if (/#$/.test(head)) return true;
  // Letters, a joint, then the number: KAFKA-18622, solr-10, sirot_3344, branch-3.4.
  if (/\p{L}[-_./]$/u.test(head) || /\p{L}\p{L}*[-_][\p{L}\d]*[-_]$/u.test(head)) return true;
  // Letters on both sides: StandardS3EncryptionService, i18n.
  if (/\p{L}$/u.test(head) && /^\p{L}/u.test(tail) && !/^(st|nd|rd|th)\b/i.test(tail)) return true;
  // A version: three parts, or a part that is x, or two parts beside a branch arrow or the word for one.
  if (/^\.(\d+|x\b)/i.test(rest) || /\d\.$/.test(head)) return true;
  if (/^\d+\.\d+$/.test(raw) && (/^\s*->/.test(rest) || /(->|\bbranch|\btrunk)\s*$/i.test(before))) return true;
  // A comparison in code: "offset > 0".
  if (/[<>=]\s*$/.test(before)) return true;
  // Nothing counted after it, no unit stuck to it, no percent: "4.17 main branch", "9.10", "Map 3", "Python 3.11" are names.
  const w = rest.match(/^\s*([A-Za-z]+)(?:\s+([A-Za-z]+))?/);
  const countsSomething = /^[A-Za-z%]/.test(rest) || /^\s*(%|percent|per cent)/i.test(rest) || (!!w && (!!nounOf(w[1].toLowerCase(), w[2]?.toLowerCase()) || SCALE.has(w[1].toLowerCase())));
  if (countsSomething) return false;
  if (/^\d+\.\d+$/.test(raw)) return true;
  const lead = before.match(/(?:^|[\s,(])([A-Z][a-z]+)\s+$/);
  return !!lead && before.trim() !== lead[1] && lead[1] !== 'I' && !MONTHS.has(lead[1].toLowerCase()) && !CURRENCY.test(lead[1].toUpperCase());
}

const DATE_LEAD = new Set(['on', 'of', 'by', 'since', 'until', 'before', 'after', 'from', 'through', 'and', 'the']);
const ordinalOk = (n: number, suffix: string) => {
  const want = n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return n >= 1 && n <= 31 && suffix.toLowerCase() === want;
};

/**
 * The first number in a sentence that the ledger does not hold for what it counts, or null.
 * Each number is read with the word after it: "14 reviews" must be the review count, "26 days" the days of a marked item.
 * Percent signs, scale words ("million", "k") and numbers with no counted noun are refused. A day of a date and a year of the period are not counts.
 */
function badNumber(sentence: string, ledger: Ledger, ids: string[]): { shown: string; uncounted: boolean } | null {
  const text = figures(stripMarks(sentence));
  // A figure the person marks as their own is shown to every reader as theirs. It never covers a count of their own work.
  const mine = ownFigures(text);
  const years = new Set([Number(ledger.period.start.slice(0, 4)), Number(ledger.period.end.slice(0, 4))]);
  const titled = new Set(ids.flatMap((id) => ledger.items.find((i) => i.id === id)?.title.match(/\d[\d,]*(?:\.\d+)?/g) ?? []));
  const re = /\d[\d,]*(?:\.\d+)?/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const raw = m[0];
    const idx = m.index;
    const own = mine.has(idx);
    const n = Number(raw.replace(/,/g, ''));
    // Letters stuck to the number: only a short tag is a label (Q3, v2, FY25). "USD500000" is a number.
    const stuck = text.slice(0, idx).match(/[A-Za-z]+$/)?.[0];
    if (stuck && SHORT_TAG.test(stuck) && n <= 99) continue;
    if (partOfAName(text, idx, raw)) continue;
    const rest = text.slice(idx + raw.length);
    const ord = rest.match(/^(st|nd|rd|th)\b/i);
    if (ord && ordinalOk(n, ord[1])) continue; // 2nd, 3rd of May
    const negative = /(^|\s)[-−]$/.test(text.slice(0, idx));
    const shownRaw = negative ? `-${raw}` : raw;
    // "HTTP 500", "Node 24", "version 2.1", "Sprint 14": the number is part of a name, not a count.
    if (NAME_BEFORE.test(text.slice(0, idx))) continue;
    const pct = rest.match(/^\s*(%|percent|per cent)/i);
    if (pct && own) continue;
    if (pct) return { shown: `${shownRaw}${pct[1] === '%' ? '%' : ' percent'}`, uncounted: false };
    if (ord) return { shown: shownRaw, uncounted: false }; // an ordinal above 31 is a rank claim
    const words = rest.match(/^\s*([A-Za-z]+)(?:\s+([A-Za-z]+))?/);
    const w1 = words?.[1]?.toLowerCase();
    const w2 = words?.[2]?.toLowerCase();
    // "Java 17", "the 500 errors": quoted from the title. "500 tickets" still counts tickets, and "40%" is still a figure.
    if (titled.has(raw) && !nounOf(w1, w2) && !(w1 && SCALE.has(w1))) continue;
    // With "(my figure)": money, scales and measures that are not counts of the ledger.
    if (own && !nounOf(w1, w2)) continue;
    if (w1 && SCALE.has(w1)) return { shown: `${shownRaw} ${w1}`, uncounted: false };
    const prevWords = text.slice(0, idx).trim().split(/\s+/).map((w) => w.toLowerCase().replace(/[^a-z]/g, '')).filter(Boolean);
    const prev = prevWords[prevWords.length - 1] ?? '';
    if (w1 && MONTHS.has(w1) && !negative && Number.isInteger(n) && n >= 1 && n <= 31) {
      // The day of a date. "may" is also a verb, so it needs a date around it: a lead word, or a comma, year or end after it.
      const afterMonth = rest.replace(/^\s*[A-Za-z]+/, '');
      if (w1 !== 'may' || DATE_LEAD.has(prev) || /^\s*(,|\.|$|\d{4})/.test(afterMonth)) continue;
    }
    if (Number.isInteger(n) && years.has(n) && (YEAR_LEAD.has(prev) || MONTHS.has(prev))) continue;
    const key = nounOf(w1, w2);
    if (negative || !key) return { shown: shownRaw, uncounted: !negative };
    const after = rest.split(/\s+/).map((w) => w.toLowerCase().replace(/[^a-z]/g, '')).filter(Boolean).slice(1);
    if (!allowedFor(key, ledger, ids, prevWords, after).some((a) => Math.abs(a - n) < 0.05)) return { shown: shownRaw, uncounted: false };
  }
  return null;
}

/**
 * True when an opinion sentence names a count or a figure. A year, a quarter, a version, a date and a name with a number are not counts,
 * so "In 2027 I want to lead a project" passes.
 */
function namesACount(sentence: string): boolean {
  const text = figures(stripMarks(sentence));
  for (const m of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const raw = m[0];
    const before = text.slice(0, m.index);
    const rest = text.slice(m.index! + raw.length);
    const n = Number(raw.replace(/,/g, ''));
    const stuck = before.match(/[A-Za-z]+$/)?.[0];
    if (stuck && SHORT_TAG.test(stuck) && n <= 99) continue;
    if (NAME_BEFORE.test(before)) continue;
    const ord = rest.match(/^(st|nd|rd|th)\b/i);
    if (ord && ordinalOk(n, ord[1])) continue;
    const w = rest.match(/^\s*([A-Za-z]+)(?:\s+([A-Za-z]+))?/);
    const w1 = w?.[1]?.toLowerCase();
    // The day of a date. "may" is also a verb, so it needs a date around it.
    if (w1 && MONTHS.has(w1) && Number.isInteger(n) && n >= 1 && n <= 31) {
      const lead = before.trim().split(/\s+/).pop()?.toLowerCase().replace(/[^a-z]/g, '') ?? '';
      if (w1 !== 'may' || DATE_LEAD.has(lead) || /^\s*(,|\.|$|\d{4})/.test(rest.replace(/^\s*[A-Za-z]+/, ''))) continue;
    }
    // "I want to mentor 2 new starters": a plan, not a claim about the work done.
    if (A_PLAN.test(text) && !nounOf(w1, w?.[2]?.toLowerCase()) && !(w1 && SCALE.has(w1)) && !/[$€£]\s*$/.test(before) && !/^\s*(%|percent|per cent)/i.test(rest)) continue;
    // A year as written, with no counted thing after it and no money sign before it.
    if (/^(19|20)\d\d$/.test(raw) && !nounOf(w1, w?.[2]?.toLowerCase()) && !/[$€£]\s*$/.test(before) && !/^\s*(%|percent|per cent)/i.test(rest)) continue;
    return true;
  }
  return false;
}

/** The check on one sentence. Returns the reason it is refused, or null when it passes. */
export function checkSentence(sentence: string, section: Section, ledger: Ledger): string | null {
  const ids = marksIn(sentence);
  const known = new Set(ledger.items.map((i) => i.id));
  const bad = ids.find((id) => !known.has(id));
  if (bad) return `${shown(bad)} is not in your ledger`;
  if (section.type === 'reflection') return namesACount(sentence) ? 'A reflection section may not name a count' : null;
  if (ids.length === 0) return 'It has no proof mark';
  // A claim to have finished needs at least one of the marked work items to be one the person finished.
  const said = stripMarks(sentence).trim();
  if (FINISH_CLAIM.test(said)) {
    const marked = ids.map((id) => ledger.items.find((i) => i.id === id)!);
    const proved = marked.some((i) => i.kinds.includes('finished') || (i.kinds.includes('page-written') && WRITTEN_THING.test(said)));
    const workItem = marked.find((i) => i.source === 'jira');
    if (!proved) return workItem ? `${workItem.id} is not work you finished` : 'No work you finished is marked';
  } else if (OWN_CLAIM.test(said)) {
    const marked = ids.map((id) => ledger.items.find((i) => i.id === id)!);
    const mine = marked.some((i) => i.kinds.includes('finished') || i.kinds.includes('given') || i.kinds.includes('page-written'));
    const workItem = marked.find((i) => i.source === 'jira');
    if (!mine) return workItem ? `${workItem.id} is not work you finished or were given` : 'No work of yours is marked';
  }
  const num = badNumber(sentence, ledger, ids);
  if (num !== null) return `The number ${num.shown} is not a count in your ledger${num.uncounted ? '. If it is your own figure, write (my figure) after it' : ''}`;
  if (LEAD_CLAIM.test(said) && !OWN_WORDS.test(said)) return 'A work item cannot show that you led it. Say what you did with it, or add (my words) to show the claim is yours';
  if (!OWN_WORDS.test(said)) {
    const word = biggerWord(said, ids.map((id) => ledger.items.find((i) => i.id === id)!));
    if (word) return `The work cannot show "${word}". Take it out, or add (my words) to show it is your view`;
  }
  if (OWN_CLAIM.test(said) && !OWN_WORDS.test(said)) {
    const off = unseenClaim(said, ids.map((id) => ledger.items.find((i) => i.id === id)!));
    if (off) return `The title of ${shown(off.id)}, "${off.title}", does not show that. Use words from the work, or add (my words) to show the claim is yours`;
  }
  return null;
}

/** Words that say what was done, not what it was done to. They never count towards matching a title. */
const PLAIN = new Set(('about after again also been before being better built closed completed could delivered done during each finished first from have helped into just last later made more most much other over seen shipped should some started than that their them then there these they thing things this those through time took under used very was well were what when where which while will with work worked working would year years team teams ticket tickets item items daily release rebuilt wrapped saw led').split(' '));
const wordsOf = (s: string) => (s.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => w.length > 3 && !PLAIN.has(w));
const meet = (a: string, b: string) => a === b || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5));

/** "I built", "I designed": a claim to have made the thing. A work item shows it was yours, not who made what in it. */
const MAKING = /(?:\bI(?:\s+(?:also|then|have|had))?|^\W*(?:Successfully\s+)?)\s*\b(built|created|designed|implemented|developed|architected|launched|migrated|owned|established|founded|introduced)\b/i;
/** The base form of each, as a title would say it. */
const MADE: Record<string, string> = { built: 'build', created: 'create', designed: 'design', implemented: 'implement', developed: 'develop', architected: 'architect', launched: 'launch', migrated: 'migrate', owned: 'own', established: 'establish', founded: 'found', introduced: 'introduce' };
/**
 * Words that claim more than that the work was done: praise, size, effect, and who gained. A list, so it can miss a word; a word it
 * misses is still not shown as proved, only as not checked.
 */
const CLAIMS_MORE = new Set((
  'lovely great good excellent amazing outstanding superb brilliant fantastic strong solid impressive successful successfully major big bigger large ' +
  'key vital essential important complex difficult hard tough whole entire entirely completely fully every only much many far greatly sharply ' +
  'smoothly seamlessly quickly faster quicker better easier safer cheaper simpler fewer less improved improve improves improving reduced reduce ' +
  'reducing increased increase increasing doubled halved tripled saved saving boosted accelerated transformed revolutionised revolutionized ' +
  'eliminated prevented customers customer users clients revenue cost costs savings complaints adoption satisfaction performance reliability ' +
  'quality impact value learned learnt taught picked habits skills mentored coached'
).split(' '));
/** Words about doing and finishing that a plain sentence about work may use without the title saying them. */
const DOING = new Set('another release daily done through ticket tickets team wrapped year before first from also finished completed delivered shipped closed resolved took saw with into onto wrote written writing updated reported reviewed helped reworked rework page pages'.split(' '));
/** Words that point back at the cited work itself ("I resolved the issue"), or name the ordinary parts of doing it. */
const THE_WORK = new Set('issue issues problem problems change changes code patch patches test tests pull request requests comment comments fix fixes bug bugs ticket tickets this that these those above it description status document documents'.split(' '));
const named_verbs = new Set(CLAIM_VERBS.split('|'));
/** What a person did to some work, in the words people use. They say nothing about which item it was. */
const DID = new Set('fixed added updated removed changed checked tested attached merged committed raised opened filed verified investigated prepared upgraded enabled disabled extracted moved renamed refactored rewrote submitted uploaded pushed posted deleted replaced improved reproduced ported backported reverted documented'.split(' '));

/** What a passing sentence claims beyond the cited work, or details it adds that no record holds. */
function secondLook(sentence: string, ledger: Ledger): { hint: string } | { linked: true } | null {
  const cited = marksIn(sentence).map((id) => ledger.items.find((i) => i.id === id)).filter((i): i is LedgerItem => !!i && i.source !== 'graph');
  const said = stripMarks(sentence);
  // The person's own words are theirs.
  if (cited.length === 0 || OWN_WORDS.test(said)) return null;
  const titles = cited.flatMap((i) => (i.title.toLowerCase().match(/\p{L}{3,}/gu) ?? []).map(stem));
  const inTitle = (w: string) => titles.some((t) => t === stem(w) || meet(stem(w), t));
  const made = said.match(MAKING)?.[1]?.toLowerCase();
  if (made && !titles.includes(stem(MADE[made])) && !titles.includes(stem(made))) return { hint: `The work shows it was yours, not that you ${made} it. Keep it if that is true, or add (my words)` };
  const claims = [...new Set((said.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter((w) => CLAIMS_MORE.has(w) && !inTitle(w)))];
  // A count has its own rule, so the words around one are not asked about.
  if (!/\d/.test(said)) {
    const about = wordsOf(said).filter((w) => !THE_WORK.has(w) && !DOING.has(w) && !DID.has(w) && !CLAIMS_MORE.has(w));
    const itsTitle = cited.flatMap((i) => wordsOf(i.title));
    if (about.length >= 2 && itsTitle.length > 0 && !wordsOf(said).some((w) => itsTitle.some((t) => meet(w, t)))) {
      return { hint: `Nothing here matches the title of ${shown(cited[0].id)}, "${cited[0].title}". Check that it is the right mark.` };
    }
  }
  if (claims.length) return { hint: `The work does not say ${claims.slice(0, 3).map((w) => `"${w}"`).join(', ')}. Check that it is yours to say` };
  // "143 issues": the counted word is checked with its number.
  const extra = wordsOf(said).filter((w) => !DOING.has(w) && !named_verbs.has(w) && !inTitle(w) && !(/\d/.test(said) && nounOf(w, undefined)));
  return extra.length ? { linked: true } : null;
}

/**
 * The check on each sentence (plan 05 section 6.3). The same check runs on a drafted section and on a hand edit.
 * Work sections: every sentence needs a proof mark, each mark must be in this person's ledger, and every number must be a count the ledger holds
 * for what it counts. Reflection sections: a sentence may have no mark, but may not name a count.
 */
export function checkSection(text: string, section: Section, ledger: Ledger): CheckResult {
  const failures: Failure[] = [];
  const hints: Hint[] = [];
  const linked: string[] = [];
  for (const sentence of splitSentences(text)) {
    const reason = checkSentence(sentence, section, ledger);
    if (reason) { failures.push({ sentence, reason }); continue; }
    const look = section.type === 'work' ? secondLook(sentence, ledger) : null;
    if (look && 'hint' in look) hints.push({ sentence, hint: look.hint });
    else if (look) linked.push(sentence);
  }
  return { ok: failures.length === 0, failures, ...(hints.length ? { hints } : {}), ...(linked.length ? { linked } : {}) };
}
