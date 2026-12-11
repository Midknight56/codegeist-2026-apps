import type { Counts, Draft, Ledger, LedgerItem, Period, Section } from './types';
import { DEFAULT_TEMPLATE } from './template';
import { countsFromItems } from './ledger';

/** A seeded random number generator, so the sample year is the same on every run. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const THINGS = ['supplier onboarding', 'invoice approvals', 'benefits sign up', 'quarterly report', 'vendor contracts', 'travel policy', 'new starter pack', 'budget forecast', 'customer survey', 'event plan', 'expense claims', 'training plan', 'office move', 'renewal reminders', 'help desk answers', 'price list'];
const WORKS = ['rewrite', 'clean up', 'speedup', 'fix', 'redesign', 'rollout', 'handover', 'review notes'];
const PAGES = ['Supplier onboarding guide', 'New starter handbook', 'Month end checklist', 'Travel policy notes', 'Budget forecast method', 'Expense claims guide', 'Survey findings', 'Renewal calendar', 'Office move plan'];
const HANDBOOK = ['Onboarding', 'Approvals', 'Complaint steps', 'Purchase steps', 'Naming rules', 'Quality checks', 'Support hours', 'Team goals', 'Meeting notes', 'Planning', 'Retro notes', 'Glossary', 'Access requests', 'Policy changes'];

const pad = (n: number) => String(n).padStart(2, '0');

export interface SampleYear {
  person: { name: string; id: string };
  period: Period;
  template: Section[];
  ledger: Ledger;
  draft: Draft;
}

/**
 * Sam Rivera's year, made up and kept inside the app (plan 05 section 13): 143 finished items over 12 months.
 * The five largest items of the first five months are not in the draft, which names only 12 items, all from June on.
 * Every count is the number of rows of its kind, so a filter on the ledger shows what the count says.
 */
export function sampleYear(): SampleYear {
  const period: Period = { start: '2026-01-01', end: '2026-12-06' };
  const rnd = rng(143);
  const items: LedgerItem[] = [];
  const earlyBig: [number, string][] = [[41, '2026-01-22'], [38, '2026-02-19'], [35, '2026-03-12'], [33, '2026-04-09'], [31, '2026-05-14']];
  const lateBig: [number, string][] = [[30, '2026-06-12'], [28, '2026-07-17'], [27, '2026-08-21'], [26, '2026-09-18'], [25, '2026-11-06']];

  // The kind of work steps on by three, so neighbours are not all rewrites.
  const title = (i: number) => `${THINGS[i % THINGS.length]} ${WORKS[(i * 3 + Math.floor(i / THINGS.length)) % WORKS.length]}`;
  let logged = 0;
  let reported = 0;
  const add = (i: number, size: number, date: string) => {
    const kinds: LedgerItem['kinds'] = ['finished', 'given', 'touched'];
    if (i % 7 < 3 && logged < 61) { kinds.push('logged'); logged++; }
    if (i % 4 === 0 && reported < 34) { kinds.push('reported'); reported++; }
    items.push({ id: `SAM-${101 + i}`, kinds, date, title: title(i), source: 'jira', size, sizeKnown: true, project: 'SAM' });
  };
  [...earlyBig, ...lateBig].forEach(([size, date], i) => add(i, size, date));
  // A year has busy months and quiet ones. This many of the other 133 items fell in each month, January first.
  const BY_MONTH = [8, 10, 17, 12, 15, 9, 5, 4, 16, 19, 14, 4].flatMap((n, m) => new Array<number>(n).fill(m));
  for (let i = 10; i < 143; i++) {
    const month = BY_MONTH[(i * 53) % BY_MONTH.length]; // 0 is January; 53 shares no factor with 133, so each place is used once
    const day = month === 11 ? 1 + (i % 5) : 1 + ((i * 7) % 27);
    const size = Math.round((0.5 + rnd() * 23.5) * 10) / 10;
    add(i, size, `2026-${pad(month + 1)}-${pad(day)}`);
  }
  // 8 items given to Sam that are still open, and 36 items Sam touched on other people's work (22 of them with a comment of help).
  for (let k = 0; k < 8; k++) items.push({ id: `SAM-${301 + k}`, kinds: ['given', 'touched'], date: `2026-${pad(7 + (k % 5))}-${pad(3 + k)}`, title: `${THINGS[(k * 3) % THINGS.length]} work in progress`, source: 'jira', size: Math.round((2 + rnd() * 9) * 10) / 10, sizeKnown: true, project: 'SAM' });
  for (let k = 0; k < 36; k++) items.push({ id: `SAM-${401 + k}`, kinds: k < 22 ? ['touched', 'helped'] : ['touched'], date: `2026-${pad(1 + (k % 11))}-${pad(2 + (k % 25))}`, title: `${THINGS[(k * 5) % THINGS.length]} for another team`, source: 'jira', size: 0, sizeKnown: false, project: 'SAM' });

  // Pages. No reviews, goals or teams: the app has no permission to read them, so its example shows none.
  PAGES.forEach((t, k) => items.push({ id: `page:${901 + k}`, kinds: ['page-written'], date: `2026-${pad(1 + ((k * 5) % 11))}-10`, title: t, source: 'confluence', size: 0, sizeKnown: false }));
  HANDBOOK.forEach((t, k) => items.push({ id: `page:${910 + k}`, kinds: ['page-improved'], date: `2026-${pad(1 + ((k * 3) % 11))}-15`, title: `Handbook: ${t}`, source: 'confluence', size: 0, sizeKnown: false }));
  items.sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)));

  // Hours and status moves are not rows, so they are fixed numbers of the sample.
  const counts: Counts = { ...countsFromItems(items), loggedHours: 214.5, steps: 402 };
  const ledger: Ledger = { person: 'sample-sam', period, items, counts, couldNotRead: [] };

  // The draft: 12 marks, all from June on. The five late large items, and seven middle ones.
  const finished = items.filter((i) => i.id.startsWith('SAM-1') || i.id.startsWith('SAM-2'));
  const late = lateBig.map((_, i) => finished.find((f) => f.id === `SAM-${101 + 5 + i}`)!);
  const mids = finished
    .filter((f) => f.date >= '2026-06-01' && f.size >= 12 && !late.includes(f))
    .sort((a, b) => a.id.localeCompare(b.id))
    .slice(0, 7);
  // Written the way a person writes: no two sentences of a section start alike. Each keeps its proof mark.
  const say = (words: string, it: LedgerItem) => `${words.replace('*', it.title)} [${it.id}].`;
  const lateWords = ['I delivered the *', 'I took the * from first ticket to done', 'I shipped the *', 'I saw the * through to release', 'I closed the * with the team'];
  const midWords = ['I also finished the *', 'The * is done and in daily use', 'I wrapped up the * before the year end'];
  const sections: Record<string, string> = {
    achievements: [...late.map((it, i) => say(lateWords[i], it)), ...mids.slice(0, 3).map((it, i) => say(midWords[i], it))].join(' '),
    skills: [say('Working on the * taught me tools I had not used', mids[3]), say('I picked up better testing habits on the *', mids[4])].join(' '),
    'wider-company': [say('I helped another team with the *', mids[5]), say('When another team asked about the *, I stepped in', mids[6])].join(' '),
    strengths: 'I plan the work in small steps, and I hand work over with clear notes.',
    'next-goals': 'Next year I want to take on one larger design from the start.',
    support: 'I would like time to mentor a new teammate.',
  };
  return { person: { name: 'Sam Rivera', id: 'sample-sam' }, period, template: DEFAULT_TEMPLATE, ledger, draft: { sections } };
}
