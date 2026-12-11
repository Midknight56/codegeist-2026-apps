// Every outside name the page can show, and its plain words for Presentation view (docs/BUILD.md, "Screens that will
// be filmed"). Numbers and behaviour do not change.
export const OUTSIDE_NAMES = ['Hugging Face', 'MA-PMO', 'Zenodo', 'Montgomery', 'Creative Commons', 'Appfire', 'Rich Filters', 'Apache', 'Hadoop', 'XWiki'];

export interface Words {
  sourceShort: string;
  sourceLong: string;
  credit: string;
  sampleProject: string;
  sampleNote: string;
  /** the week of public tickets: its name in the picker, the line under the scope, a saved check's scope, the sample */
  weekOption: string;
  weekLine: string;
  weekSaved: string;
  weekCheck: string;
  sampleMakes: string;
  /** the first screen's real case: one line under the scope, "Why this data" under it, and what happened next */
  releaseOption: string;
  releaseLine: string;
  releaseWhy: string;
  releaseCheck: string;
  snapshot: string;
  releaseAfter: string;
}

/** A saved name or scope label, as stored: with Presentation view on, a label saved before it was turned on shows no sample word. */
export function plainLabel(text: string, presentation: boolean): string {
  return presentation ? text.replace(/\b(T|t)he sample project\b/g, '$1he project') : text;
}

/** The line over the person's own last run, when a run with nobody signed in came after it. */
export function ownRunNote(at: string, afterEdit: boolean): string {
  return `Your own last run${at ? `, ${at}` : ''}, before ${afterEdit ? 'the edit was checked' : 'the daily run'}:`;
}

export function words(presentation: boolean): Words {
  if (presentation) {
    return {
      sourceShort: 'Real tickets from public Jira trackers, kept in a research archive',
      sourceLong: 'The first screen is one release of a public open source project, read from its own public tracker: only each ticket\'s key, the day it was made, its work type and its components on that day are kept. Real tickets and sprint records from a public research archive of open issue trackers, copied in January 2022. For the week of tickets, only the key, the day it was made, its work type and its components are kept; for the sprints, only the key, whether it had an owner and its story points.',
      credit: 'Credit for the records is given in the written guide.',
      sampleProject: 'A project shaped like that week',
      sampleNote: '',
      weekOption: 'A week of open tickets, May 2019, 10 tickets',
      weekLine: "The two queue rules are an example: the project's own queues are not public. Checked by Jira: its own search picks the same tickets for every rule on this screen. The tickets were made 6 to 12 May 2019 and copied in January 2022, while still open; read again on the project's own site on 9 December 2026, the 4 in neither queue are still open, with no component.",
      weekSaved: 'The public week of tickets',
      weekCheck: 'Public week split',
      sampleMakes: 'The 10 tickets of that week, with their real components as labels, and two saved filters: common, and every other label.',
      releaseOption: 'One release of a public project, 90 tickets',
      releaseLine: "A real team's own saved release notes filter, and its plain opposite.",
      releaseWhy: "On 11 Feb 2025 a contributor told the project's forum that this filter counted 65 tickets and missed 3 with no component. Each ticket's components at that hour come from the tracker's own change logs, and 4 tickets still confidential then are left out, so the counts match that report. The other queue is the plain opposite: tickets only developers need. Read on 9 December 2026.",
      releaseCheck: 'Release notes split',
      snapshot: 'the 90 tickets fixed in one release of a public open source project',
      releaseAfter: 'The project set these 3 components by hand that day, and on 4 Mar 2025 wrote a rule: every ticket gets a component. Since then 14 more tickets were fixed with none. Today 35 of its 204 release filters miss 49 tickets.',
    };
  }
  return {
    sourceShort: 'Public Jira tickets from The Public Jira Dataset (CC BY 4.0)',
    sourceLong: 'The XWiki 16.10.0 release is read from jira.xwiki.org, XWiki\'s public tracker: only each ticket\'s key, the day it was made, its work type and its components on 11 Feb 2025 are kept. The week of Apache Hadoop tickets comes from The Public Jira Dataset on Zenodo, its January 2022 copy of issues.apache.org; only the key, the day it was made, its work type and its components are kept. The sprints come from the Jira Sprint Delivery dataset on Hugging Face (revision 8f00be0), adapted by MA-PMO from the same dataset; only the key, whether it had an owner and its story points are kept.',
    credit: 'Lloyd Montgomery, Clara Lüders, Walid Maalej, The Public Jira Dataset (Zenodo, 10.5281/zenodo.15719919); the sprints as adapted by MA-PMO. Creative Commons Attribution 4.0, creativecommons.org/licenses/by/4.0.',
    sampleProject: 'The sample project',
    sampleNote: 'This is a sample: the 10 Hadoop tickets of that week, with their real components.',
    weekOption: 'Hadoop, 6 to 12 May 2019, 10 tickets',
    weekLine: "The tickets and their components are real. The two queue rules are an example: Hadoop's own queues are not public. Checked by Jira: issues.apache.org's own search picks the same tickets for every rule on this screen. The tickets were made 6 to 12 May 2019; a research archive copied them from issues.apache.org in January 2022, while still open; we read them again there on 9 December 2026, and the 4 in neither queue are still open, with no component.",
    weekSaved: 'The public Hadoop week',
    weekCheck: 'Hadoop week split',
    sampleMakes: 'The 10 public Hadoop tickets of that week, with their real components as labels, and two saved filters: common, and every other label.',
    releaseOption: 'XWiki 16.10.0, 90 tickets',
    releaseLine: 'XWiki\'s own saved filter "Issues fixed in XWiki 16.10.0" (jira.xwiki.org filter 16837), and its plain opposite.',
    releaseWhy: "On 11 Feb 2025 a contributor told XWiki's forum that this filter counted 65 tickets and missed 3 with no component. Each ticket's components at that hour come from jira.xwiki.org's own change logs, and 4 tickets still confidential then are left out, so the counts match that report. The other queue is the plain opposite: tickets only developers need. Read on 9 December 2026.",
    releaseCheck: 'XWiki 16.10.0 split',
    snapshot: 'the 90 tickets fixed in XWiki 16.10.0',
    releaseAfter: 'XWiki set these 3 components by hand that day, and on 4 Mar 2025 wrote a rule: every ticket gets a component. Since then 14 more tickets were fixed with none. Today 35 of its 204 release filters miss 49 tickets.',
  };
}

/** Plain words for a group of tickets. A colour is never the only signal. */
export const GROUP_WORDS = {
  neither: { title: 'Missing', line: 'in neither queue' },
  both: { title: 'In both queues', line: 'in both queues' },
  first: { title: 'First queue only', line: 'in the first queue only' },
  second: { title: 'Second queue only', line: 'in the second queue only' },
} as const;

export const EXAMPLES = [
  { id: 'release', label: 'Release notes, and developers only', first: 'component = "Development Issues only"', second: 'component != "Development Issues only"', sprintId: 0, set: 'xwiki' as const, why: "The split the app opens with: a real team's own release notes filter, and its plain opposite. It never matches a ticket with no component." },
  { id: 'mine-not-mine', sprintId: 4, label: "My work, and everyone else's", first: 'assignee = currentUser()', second: 'assignee != currentUser()', why: 'The pair Jira users ask about on the community forum. "Not mine" never matches a ticket with no owner.' },
  { id: 'component', label: 'One component, and every other', first: 'component = common', second: 'component != common', sprintId: 0, set: 'hadoop' as const, why: 'Example rules on a real week of open tickets of another public project. "Every other component" never matches a ticket with no component.' },
  { id: 'estimate', sprintId: 4, label: 'Small work, and big work', first: '"Story Points" < 5', second: '"Story Points" >= 5', why: 'A split on a number field, on a real public sprint. A ticket with no estimate is in neither queue: Jira never matches an empty number with < or >=.' },
  { id: 'two-part', sprintId: 0, set: 'hadoop' as const, label: 'Common work or any bug, and the rest', first: 'component = common OR issuetype = Bug', second: 'component != common AND issuetype != Bug', why: 'A rule with two parts, on the real public week. The usual fix, "add OR is EMPTY", puts a bug with no component in both queues.' },
  { id: 'two-fields', sprintId: 4, label: 'Two fields: shows tickets in both queues', first: 'assignee is not EMPTY', second: '"Story Points" is not EMPTY', why: 'A pair on two different fields, to show what "in both queues" means: a ticket with an owner and an estimate is in both.' },
];
const NAMES: Record<string, [string, string]> = { release: ['Developers only', 'Release notes'], component: ['Common', 'Every other component'], 'mine-not-mine': ['My work', "Everyone else's work"], 'two-part': ['Common work or any bug', 'The rest'], listed: ['Common', 'Other components, listed'] };
/** The example pairs have names; any other pair is "first" and "second". */
export const queueNames = (first: string, second: string) => {
  // a pair keeps its names after the repair, which only adds "OR <field> is EMPTY" to one rule
  const same = (rule: string, ex: string) => rule === ex || (rule.startsWith(`${ex} OR `) && / is EMPTY\)?$/i.test(rule));
  const e = EXAMPLES.find((x) => same(first.trim(), x.first) && same(second.trim(), x.second));
  // the listed-components trap opens from its own tile, not from Try other rules: one Hadoop component is named "test"
  const id = e?.id ?? (first.trim() === 'component = common' && second.trim().startsWith('component in (') ? 'listed' : '');
  return NAMES[id] ?? ['First queue', 'Second queue'];
};

/** A pair from the scan, put in the order the page opens it: the queue the scan would change goes second,
 *  so the page's default ("keep the first queue") changes that queue and never the other one. */
export function scanOpen<S>(p: { scope: string; first: S; second: S; changed?: 'first' | 'second' }) {
  const swap = p.changed === 'first';
  return { scope: { source: 'live' as const, jql: p.scope, label: p.scope }, first: swap ? p.second : p.first, second: swap ? p.first : p.second };
}

/** Two rules word by word: each line keeps its own words, and "gone" marks a word the other line does not have. */
export function wordDiff(from: string, to: string) {
  const split = (s: string) => s.match(/\s*(?:[()]|[^\s()]+)/g) ?? [];
  const a = split(from);
  const b = split(to);
  const t = (x: string) => x.trim().toLowerCase();
  // longest common run of words, so a moved bracket or an added OR shows as the only change
  const n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = t(a[i]) === t(b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const keepA = new Set<number>(), keepB = new Set<number>();
  for (let i = 0, j = 0; i < n && j < m;) {
    if (t(a[i]) === t(b[j])) { keepA.add(i++); keepB.add(j++); } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  return { from: a.map((w, i) => ({ w, gone: !keepA.has(i) })), to: b.map((w, j) => ({ w, gone: !keepB.has(j) })) };
}
