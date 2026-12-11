import type { Draft, Ledger, LedgerItem, Section } from './types';
import { monthName, monthsOf } from './period';
import { checkSentence, marksIn, splitSentences } from './check';

/**
 * The ledger ids the draft names. Only the sections of the form are read, and only a sentence that passes the whole check counts:
 * a sentence with a wrong number or a bad mark names nothing.
 */
export function draftMarks(draft: Draft, template: Section[], ledger: Ledger): Set<string> {
  const out = new Set<string>();
  for (const sec of template) {
    for (const s of splitSentences(draft.sections[sec.id] ?? '')) {
      if (checkSentence(s, sec, ledger) !== null) continue;
      for (const id of marksIn(s)) out.add(id);
    }
  }
  return out;
}

export interface Forgotten {
  largest: { item: LedgerItem; inDraft: boolean }[];
  missing: LedgerItem[];
  line: string;
  byMonth: { month: string; done: number; named: number }[];
  /** False when no finished item has a size, so the list is the finished work, oldest first. */
  bySize: boolean;
  /** Pages the person wrote that the draft does not name. */
  pagesMissing: LedgerItem[];
}

/** The largest finished work (size known), each marked in the draft or missing, and the bar by month. */
export function forgottenWork(ledger: Ledger, drafted: Set<string>, top = 10): Forgotten {
  const finished = ledger.items.filter((i) => i.kinds.includes('finished'));
  const sized = finished.filter((i) => i.sizeKnown && i.size > 0);
  // Many workflows never use an "in progress" step. Their finished work is still listed, oldest first.
  const bySize = sized.length > 0;
  const largest = [...(bySize ? sized : finished)]
    .sort((a, b) => (bySize ? b.size - a.size : 0) || a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .slice(0, top)
    .map((item) => ({ item, inDraft: drafted.has(item.id) }));
  const missing = largest.filter((x) => !x.inDraft).map((x) => x.item);
  const n = largest.length;
  const be = (k: number) => (k === 1 ? 'is' : 'are');

  let line: string;
  const left = finished.filter((i) => !drafted.has(i.id)).length;
  if (finished.length === 0) line = 'Nothing was finished in this period.';
  else if (drafted.size === 0) line = bySize ? 'Your draft names none of your work yet.' : 'Your draft names none of your work yet. No size is known, so the oldest come first.';
  else if (!bySize) line = left === 0
    ? `Your draft names all of your ${finished.length} finished things.`
    : `Your draft leaves out ${left} of the ${finished.length} things you finished. No size is known, so the oldest come first.`;
  else if (missing.length === 0) line = `Your draft names all of your ${n} largest.`;
  else {
    // The recency line looks at finished work only: a page or a team row says nothing about how far back the draft's work goes.
    const named = finished.filter((i) => drafted.has(i.id)).sort((a, b) => a.date.localeCompare(b.date));
    const earliest = named[0]?.date.slice(0, 7);
    const before = earliest ? missing.filter((m) => m.date.slice(0, 7) < earliest) : [];
    const m = missing.length;
    const when = !earliest || before.length === 0 ? '' : before.length === m ? `${m === 1 ? ', from' : ', all from'} before ${monthName(earliest)}` : `, ${before.length} of them from before ${monthName(earliest)}`;
    line = `Your draft leaves out ${m} of your ${n} largest pieces of work${when}.`;
  }

  const byMonth = monthsOf(ledger.period).map((month) => ({
    month,
    done: finished.filter((i) => i.date.startsWith(month)).length,
    named: ledger.items.filter((i) => drafted.has(i.id) && i.date.startsWith(month)).length,
  }));
  const pagesMissing = ledger.items.filter((i) => i.kinds.includes('page-written') && !drafted.has(i.id)).slice(0, 5);
  return { largest, missing, line, byMonth, bySize, pagesMissing };
}

/** A first sentence for an item the draft does not name. A title with numbers in it is left out, so the check passes. */
export function sentenceFor(item: LedgerItem): string {
  const title = item.title.replace(/[.!?]+$/, '');
  if (item.id.startsWith('page:')) return /\d/.test(title) ? `I wrote [page ${item.id.slice(5)}].` : `I wrote ${title} [page ${item.id.slice(5)}].`;
  // A title in small letters is a thing, so it takes "the". One that starts with its own article, a capital or a name like iOS does not.
  const plain = asThing(title);
  if (/\d/.test(title)) return `I finished the work in [${item.id}].`;
  return `I finished ${asGerund(title) ?? plain} [${item.id}].`;
}

/** Words that are names, so a title that begins with one keeps its capital: "Spanish text", "Jira migration". */
const NAMES = new Set(('january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday ' +
  'english spanish french german italian portuguese dutch polish russian japanese chinese korean arabic hindi turkish swedish ' +
  'jira confluence slack google apple android windows linux github gitlab aws azure docker kubernetes python java javascript typescript react node ' +
  'stripe paypal salesforce zendesk atlassian microsoft amazon facebook twitter youtube').split(' '));
const DETERMINER = /^(the|a|an|our|my|all|some|each|every|this|that|these|those)$/i;
/**
 * A title that is a thing, said after "I finished". One in small letters takes "the". One that starts with a capital only because it
 * starts the title ("Garden gnome decorations") is put in small letters and takes "the", so no capital stands in the middle of the
 * sentence. A title with its own capitals later ("Garden Gnome Decorations", "Fix iOS sign in"), a name, or one word alone is left as it is.
 */
function asThing(title: string): string {
  const [first, ...rest] = title.split(' ');
  if (/^[a-z]{2}/.test(first)) return DETERMINER.test(first) ? title : `the ${title}`;
  if (rest.length === 0 || !/^[A-Z][a-z]+$/.test(first) || NAMES.has(first.toLowerCase()) || rest.some((w) => /^[A-Z]/.test(w))) return title;
  const lower = first.toLowerCase();
  return DETERMINER.test(lower) ? `${lower} ${rest.join(' ')}` : `the ${lower} ${rest.join(' ')}`;
}

/** The base form of a verb a title may begin with, and what follows "I finished": "Add" is "adding". */
const GERUNDS: Record<string, string> = Object.fromEntries(('add:adding fix:fixing remove:removing create:creating implement:implementing refactor:refactoring improve:improving migrate:migrating ' +
  'make:making move:moving rename:renaming enable:enabling disable:disabling handle:handling prevent:preventing allow:allowing replace:replacing upgrade:upgrading write:writing ' +
  'investigate:investigating reduce:reducing increase:increasing simplify:simplifying extract:extracting introduce:introducing delete:deleting convert:converting avoid:avoiding ' +
  'ensure:ensuring stop:stopping clarify:clarifying expose:exposing wire:wiring tidy:tidying resolve:resolving install:installing configure:configuring deploy:deploying restore:restoring ' +
  'rework:reworking redesign:redesigning rebuild:rebuilding optimize:optimizing optimise:optimising validate:validating verify:verifying prepare:preparing apply:applying define:defining ' +
  'protect:protecting secure:securing connect:connecting publish:publishing complete:completing finish:finishing use:using ' +
  'update:updating support:supporting document:documenting test:testing build:building set:setting clean:cleaning review:reviewing plan:planning run:running check:checking draft:drafting ' +
  'log:logging format:formatting limit:limiting lock:locking link:linking offer:offering reset:resetting schedule:scheduling load:loading drop:dropping split:splitting merge:merging ' +
  'sync:syncing track:tracking monitor:monitoring launch:launching ship:shipping clear:clearing close:closing open:opening join:joining port:porting refresh:refreshing change:changing bump:bumping show:showing').split(' ').map((p) => p.split(':')));
/** Verbs that are also things ("Test results", "Update notes", "Build 12"): they count as verbs only before a word like "the" or "to". */
const AS_THING = new Set('update support document test build set clean review plan run check draft log format limit lock link offer reset schedule load drop split merge sync track monitor launch ship clear close open join port refresh change bump show'.split(' '));
const AFTER_VERB = /^(the|a|an|all|our|my|this|that|these|those|some|each|every|to|in|for|of|from|on|with|up)$/i;
function asGerund(title: string): string | null {
  const [first, ...rest] = title.split(' ');
  const gerund = GERUNDS[first.toLowerCase()];
  if (!gerund || rest.length === 0) return null;
  if (AS_THING.has(first.toLowerCase()) && !AFTER_VERB.test(rest[0])) return null;
  return `${gerund} ${rest.join(' ')}`;
}

const FIRST_DRAFT = 8;

/**
 * A first draft of one question from the ledger, with no assistant: one claim to a sentence and one mark to a claim.
 * Work not yet named only. Empty for a question of opinion, and for one the ledger cannot answer by itself.
 */
export function firstDraft(ledger: Ledger, section: Section, drafted: Set<string>): string {
  if (section.type !== 'work') return '';
  const open = ledger.items.filter((i) => !drafted.has(i.id));
  const title = `${section.id} ${section.title}`;
  const plain = (s: string) => s.replace(/[.!?]+$/, '');
  const written = (item: LedgerItem, verb: string) => (/\d/.test(item.title) ? `I ${verb} [page ${item.id.slice(5)}].` : `I ${verb} ${plain(item.title)} [page ${item.id.slice(5)}].`);
  let lines: string[];
  if (/document|writ|page/i.test(title)) {
    lines = [
      ...open.filter((i) => i.kinds.includes('page-written')).map((i) => written(i, 'wrote')),
      ...open.filter((i) => !i.kinds.includes('page-written') && i.kinds.includes('page-improved')).map((i) => written(i, 'improved')),
    ];
  } else if (/collab|help/i.test(title)) {
    lines = open.filter((i) => i.kinds.includes('helped')).map((i) => (/\d/.test(i.title) ? `I helped with [${i.id}].` : `I helped with ${plain(i.title)} [${i.id}].`));
  } else if (/goal/i.test(title)) {
    lines = open.filter((i) => i.kinds.includes('goal') && !/\d/.test(i.title)).map((i) => `My work fed the goal ${plain(i.title)} [${i.id}].`);
  } else if (/skill|wider/i.test(title)) {
    lines = [];
  } else {
    const done = open.filter((i) => i.kinds.includes('finished'));
    lines = done.sort((a, b) => b.size - a.size || a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).map(sentenceFor);
  }
  return lines.slice(0, FIRST_DRAFT).join('\n');
}

export const PERIOD_WORDS = { year: 'this year', half: 'this half year', quarter: 'this quarter', since: 'in this period', '30d': 'in the last 30 days' };

/** "You finished 143 things this year. Your draft leaves out 5 of your 10 largest pieces of work, all from before June." */
export function headline(ledger: Ledger, draft: Draft, template: Section[], period: keyof typeof PERIOD_WORDS): string {
  const drafted = draftMarks(draft, template, ledger);
  const f = forgottenWork(ledger, drafted);
  const n = ledger.counts.finished;
  if (n === 0) return `You finished nothing ${PERIOD_WORDS[period]}.`;
  return `You finished ${n} ${n === 1 ? 'thing' : 'things'} ${PERIOD_WORDS[period]}. ${f.line}`;
}

/** What was finished in the last 7 days of the period and the draft does not name yet, newest first. */
export function finishedThisWeek(ledger: Ledger, drafted: Set<string>): LedgerItem[] {
  const from = new Date(Date.parse(`${ledger.period.end}T00:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10);
  return ledger.items
    .filter((i) => i.kinds.includes('finished') && !drafted.has(i.id) && i.date >= from && i.date <= ledger.period.end)
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}
