import {
  evaluate, summarize, byLane, matchProduct, matchRelease, parseTyped, planWorkItems, workItemText, DEFAULT_SETTINGS, fmtDate,
  type Component, type IndexEntry, type Product, type Settings, type ClockItem,
} from '@cg/engine-support-clock';
import { SAVED_INDEX, savedProduct, sampleComponents, SAMPLE_AS_OF, SAMPLE_FIRM } from '@cg/engine-support-clock/fixtures';

export { SAVED_INDEX, savedProduct, sampleComponents, SAMPLE_AS_OF, SAMPLE_FIRM, DEFAULT_SETTINGS, evaluate, summarize, byLane, matchProduct, matchRelease, parseTyped, planWorkItems, workItemText };
export type { Component, IndexEntry, Product, Settings, ClockItem };

export interface AppSettings extends Settings { autoOpen?: boolean; projectKey?: string; asOf?: string; started?: boolean; sample?: boolean; presentation?: boolean }
export interface ProductInfo { product?: Product; readAt?: string; from?: string; warning?: string; error?: string; url: string }
export interface AppState {
  isAdmin?: boolean; doneItems?: string[];
  components: Component[];
  settings: AppSettings;
  workItems: Record<string, string>;
  ledger: { app: string; loadedAt: string; items: { kind: string; id: string }[] } | null;
  sample: { app: string; loadedAt: string } | null;
  fairUse?: { used: number; cap: number; ok: boolean };
}

export const emptyState = (): AppState => ({ components: [], settings: { ...DEFAULT_SETTINGS }, workItems: {}, ledger: null, sample: null });

export function fromServer(raw: any): AppState {
  const e = emptyState();
  return {
    components: raw?.components ?? [],
    isAdmin: raw?.isAdmin !== false,
    doneItems: raw?.doneItems ?? [],
    settings: { ...e.settings, ...(raw?.settings ?? {}), leadDays: { ...e.settings.leadDays, ...(raw?.settings?.leadDays ?? {}) } },
    workItems: raw?.workItems ?? {},
    ledger: raw?.ledger ?? null,
    sample: raw?.sample ?? null,
    fairUse: raw?.fairUse,
  };
}

export const todayIso = () => new Date().toISOString().slice(0, 10);

/** Sample components use the saved copy of the list, so the sample numbers do not move. */
export function savedInfo(slug: string): ProductInfo {
  const p = savedProduct(slug);
  return p ? { product: p, readAt: '2026-12-06', from: 'saved copy', url: `https://endoflife.date/${slug}` } : { url: `https://endoflife.date/${slug}`, error: 'not in the saved copy' };
}

// ---- Presentation view: each component by its kind and version only. Dates and numbers never change. ----
const KINDS: [string, string][] = [
  // longest names first
  ['Red Hat Enterprise Linux', 'Operating system'], ['Microsoft Windows Server', 'Server system'], ['Windows Server', 'Server system'], ['Microsoft Windows', 'Desktop system'], ['Windows', 'Desktop system'],
  ['Ruby on Rails', 'Web framework'], ['Rails', 'Web framework'], ['Amazon Linux', 'Operating system'], ['Spring Boot', 'Web framework'], ['MongoDB Server', 'Database'], ['MongoDB', 'Database'],
  ['Microsoft .NET', 'App runtime'], ['.NET', 'App runtime'], ['Android OS', 'Phone system'], ['Android', 'Phone system'], ['PostgreSQL', 'Database'], ['MySQL', 'Database'], ['Node.js', 'Web runtime'],
  ['Python', 'Language runtime'], ['Ubuntu', 'Operating system'], ['Debian', 'Operating system'], ['Kubernetes', 'Container platform'], ['PHP', 'Language runtime'], ['Ruby', 'Language runtime'],
  ['Django', 'Web framework'], ['Elasticsearch', 'Search engine'], ['Angular', 'Web framework'], ['Laravel', 'Web framework'], ['RabbitMQ', 'Message queue'], ['Redis', 'Cache server'],
  ['Grafana', 'Dashboard tool'], ['Symfony', 'Web framework'], ['React', 'Interface library'],
];
const SLUG_WORDS: Record<string, string> = { nodejs: 'web runtime', node: 'runtime', postgres: 'database', postgresql: 'database', ubuntu: 'operating system', mysql: 'database', kubernetes: 'container platform', mongodb: 'database', rhel: 'operating system', dotnet: 'app runtime', 'amazon-linux': 'operating system', 'windows-server': 'server system', 'spring-boot': 'web framework', python: 'language runtime', php: 'language runtime', ruby: 'language runtime', android: 'phone system', django: 'web framework', elasticsearch: 'search engine', debian: 'operating system', angular: 'web framework', laravel: 'web framework', rabbitmq: 'message queue', redis: 'cache server', grafana: 'dashboard tool', symfony: 'web framework' };
// slugs that are also English words are replaced only before a version number
const VERSIONED_SLUGS: Record<string, string> = { go: 'language runtime', react: 'interface library', rails: 'web framework', windows: 'desktop system' };
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A swapped word that begins a sentence keeps the capital. */
const swap = (text: string, [re, to]: [RegExp, string]): string => text.replace(re, (...m: unknown[]) => {
  const at = m[m.length - 2] as number;
  const all = m[m.length - 1] as string;
  return /(^|[.!?]["')\]]?\s+|\n\s*)$/.test(all.slice(0, at)) ? to.charAt(0).toUpperCase() + to.slice(1) : to;
});
const PLAIN: [RegExp, string][] = [
  // a maker's codename after a version number, in quotes or in brackets ("20.04 'Focal Fossa'", "11 (Bullseye)"); "(LTS)" and such stay
  [/(?<=\d) ['\u2018][A-Z][^'\u2019\n]{1,30}['\u2019]/g, ''],
  [/(?<=\d) \((?!(?:Upcoming|Rapid)\b)\p{Lu}[\p{Ll}']+(?: \p{Lu}[\p{Ll}']+)*\)/gu, ''],
  [/https?:\/\/endoflife\.date\/\S*/g, 'the public support list'], [/\bthe public list at endoflife\.date\b/g, 'the public support list'], [/\bendoflife\.date\b/g, 'the public support list'],
  [/\bpackage\.json, \.nvmrc, Dockerfile, runtime\.txt, manifest\.yml\b/g, 'Package, runtime, container and app manifest files'],
  [/\bDockerfile\b/g, 'container file'], [/\.nvmrc\b/g, 'runtime file'],
  ...KINDS.map(([name, kind]): [RegExp, string] => [new RegExp(`(?<![A-Za-z])${esc(name)}(?![A-Za-z])`, 'g'), kind]),
  [/\bGo(?= \d)/g, 'Language runtime'],
  ...Object.entries(VERSIONED_SLUGS).map(([slug, word]): [RegExp, string] => [new RegExp(String.raw`(?<![A-Za-z.-])${slug}(?= \d)`, 'g'), word]),
  ...Object.entries(SLUG_WORDS).map(([slug, word]): [RegExp, string] => [new RegExp(`(?<![A-Za-z.-])${esc(slug)}(?![A-Za-z-])`, 'g'), word]),
  [/\ba Jira\b/g, 'a work tracker'], [/\bJira\b/g, 'the work tracker'], [/\bAtlassian\b/g, 'the platform'], [/\bForge\b/g, 'the platform'], [/\bRovo\b/g, 'the assistant'], [/\bGitHub\b/g, 'the code host'],
  [/\bHarbour Freight Co\./g, 'the firm'],
  // the app's own phrases only: a lone word such as "test" or "sample" can be part of a real name, and a name is never changed
  [/\bfor the test lab\b/g, 'for the staging lab'], [/\bsample label\b/g, 'starter label'], [/\ba sample project\b/g, 'a starter project'],
  [/\bThe sample\b/g, 'The starter data'], [/\bthe sample\b/g, 'the starter data'], [/\bNo sample is loaded\b/g, 'No starter data is loaded'],
  [/\ba made up firm\b/g, 'an example firm'],
];
let presentation = false;
export const setPresentation = (v: boolean) => { presentation = v; };
export const isPresentation = () => presentation;
export const P = (t: string): string => (presentation ? PLAIN.reduce(swap, t) : t);
export const OUTSIDE = /(?<![A-Za-z])(Node\.js|Python|PostgreSQL|Ubuntu|Windows|MySQL|Kubernetes|PHP|Ruby|Android|Django|Elasticsearch|Debian|Angular|Spring Boot|Laravel|RabbitMQ|Redis|Grafana|Symfony|MongoDB|\.NET|Red Hat|Amazon|Rails|React|Microsoft|Jira|Atlassian|Forge|Rovo|GitHub|Dockerfile|nvmrc|endoflife|nodejs|postgres|sample|Sample|tests?|made up)(?![A-Za-z])/;

// ---------- screen order and shapes ----------
/** What ends first is on top; what has no date is at the bottom. */
export const byEndDate = <T extends { daysLeft: number | null; component: { name: string } }>(items: T[]): T[] =>
  [...items].sort((a, b) => (a.daysLeft ?? 1e9) - (b.daysLeft ?? 1e9) || a.component.name.localeCompare(b.component.name));
/** How much of a clock ring is drawn. Past support is a full ring in its colour, never an empty one. */
export function ringPart(item: { daysLeft: number | null }): number {
  if (item.daysLeft === null) return 0;
  return item.daysLeft <= 0 ? 1 : Math.min(1, item.daysLeft / 365);
}
export const waitingRequests = <T extends { component: { request?: unknown } }>(items: T[]): T[] => items.filter((i) => !!i.component.request);
/** The entries whose owner is one of these teams. Owners are typed words, so capitals do not matter. */
export const ownedBy = <T extends { component: { owner?: string } }>(items: T[], teams: string[]): T[] => {
  const mine = new Set(teams.map((t) => t.trim().toLowerCase()));
  return items.filter((i) => !!i.component.owner && mine.has(i.component.owner.trim().toLowerCase()));
};

// ---------- this browser's own view ----------
const VIEW = 'sc.presentation';
export const recallView = (): boolean => { try { return localStorage.getItem(VIEW) === '1'; } catch { return false; } };
export const rememberView = (on: boolean): void => { try { localStorage.setItem(VIEW, on ? '1' : '0'); } catch { /* a browser that keeps nothing */ } };

// ---------- the register an auditor can take away ----------
const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export function registerCsv(items: { component: Component; end: { date: string | null }; label: string }[], workItems: Record<string, string>): string {
  const head = ['Component', 'Product', 'Version', 'Owner', 'Where', 'Matters', 'Support ends', 'State', 'Work item', 'Decisions'];
  const said = (d: NonNullable<Component['decision']>) => (d.kind === 'exception' ? `exception ${d.decidedAt} to ${d.until} by ${d.approver}: ${d.reason}` : d.kind === 'retired' ? `retired ${d.date}` : `upgraded ${d.date} to ${d.toRelease}`);
  const rows = items.map((i) => {
    const c = i.component;
    const decisions = (c.history ?? (c.decision ? [c.decision] : [])).map(said).join(' | ');
    return [c.name, c.product, c.version, c.owner ?? '', c.where ?? '', c.matters, i.end.date ?? 'no date published', i.label, workItems[c.id] ?? '', decisions].map((v) => cell(String(v))).join(',');
  });
  return [head.join(','), ...rows].join('\n');
}

/** The only project chosen without asking: the one Support Clock made itself. Another project is a person's own choice. */
export const ownProject = (projects: { key: string }[]): string => projects.find((p) => /^SCDEMO\d?$/.test(p.key))?.key ?? '';

// ---------- the "as of" day a person looks at is this browser's own: it never moves the board of anyone else ----------
const AS_OF = 'sc.asOf';
export const recallAsOf = (): string => { try { return localStorage.getItem(AS_OF) ?? ''; } catch { return ''; } };
export const rememberAsOf = (day: string): void => { try { if (day) localStorage.setItem(AS_OF, day); else localStorage.removeItem(AS_OF); } catch { /* a browser that keeps nothing */ } };

/** True when there is no project a person would call their own: none at all, or only the starter projects of apps. */
export const onlyStarters = (projects: { key: string }[]): boolean => !ownProject(projects) && projects.every((p) => /^(FPDEMO|FCDEMO|BIDEMO|SCDEMO)\d?$/.test(p.key));
const isSampleId = (id: string) => /^c\d\d$/.test(id);
/** Starting without the starter data: a project the person chose is the project for work items, as if set in Settings. */
export const ownStart = <T extends object>(settings: T, projectKey?: string) => ({ ...settings, started: true, ...(projectKey ? { projectKey } : {}) });
/** The sample beside what the person already has: their entries stay, an old sample entry is replaced. */
export const withSample = (mine: Component[]): Component[] => [...mine.filter((c) => !isSampleId(c.id)), ...sampleComponents()];

/** What was read and not yet added stays when more is read; the same place is not listed twice. */
export const addCands = <T extends { name: string; proposal: { version: string; where?: string } }>(have: T[], more: T[]): T[] => {
  const seen = new Set(have.map((c) => `${c.name}|${c.proposal.version}|${c.proposal.where ?? ''}`));
  return [...have, ...more.filter((c) => !seen.has(`${c.name}|${c.proposal.version}|${c.proposal.where ?? ''}`))];
};

/** How far a day is, in words a person reads: a past date says how long ago it ended, never a negative number. */
export function daysWords(daysLeft: number | null | undefined): string {
  if (daysLeft === null || daysLeft === undefined) return 'no date';
  if (daysLeft < 0) { const n = -daysLeft; return `Ended ${n} ${n === 1 ? 'day' : 'days'} ago`; }
  if (daysLeft === 0) return 'Ends today';
  return `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`;
}

/** "Counted from 15 Dec 2026, so the starter numbers stay still" on the starter data, so its numbers are not read as today's. Empty for a team's own data. */
export function sampleDayLabel(asOf: string, isSample: boolean, madeFor = asOf): string {
  // "starter data", not "sample": this chip is on the pictures of the app
  // once a person counts from another day the line would be false, so it goes
  return isSample && asOf === madeFor ? `Counted from ${fmtDate(asOf)}, the day the starter data was made for. Press Today to count from today.` : '';
}
