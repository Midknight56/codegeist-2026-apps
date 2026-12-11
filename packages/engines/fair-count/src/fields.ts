// Which Jira field gives the rows and which gives the columns. The team picks any two.
import type { Ticket } from './table';

export type FieldKind = 'affectsVersion' | 'fixVersion' | 'component' | 'label' | 'issueType' | 'priority' | 'custom';
export interface FieldSpec {
  kind: FieldKind;
  /** for a label: only labels that start with this text count, and the text is cut off */
  prefix?: string;
  /** for a custom field: its id, for example customfield_10042 */
  id?: string;
}

export const FIELD_CHOICES: { kind: FieldKind; label: string }[] = [
  { kind: 'affectsVersion', label: 'Affects version' },
  { kind: 'fixVersion', label: 'Fix version' },
  { kind: 'component', label: 'Component' },
  { kind: 'label', label: 'Label with a prefix' },
  { kind: 'issueType', label: 'Work item type' },
  { kind: 'priority', label: 'Priority' },
  { kind: 'custom', label: 'A custom field' },
];

export const jiraFieldName = (s: FieldSpec): string =>
  ({ affectsVersion: 'versions', fixVersion: 'fixVersions', component: 'components', label: 'labels', issueType: 'issuetype', priority: 'priority', custom: s.id ?? '' })[s.kind];

export const describeField = (s: FieldSpec): string =>
  s.kind === 'label' ? `Labels that start with "${s.prefix ?? ''}"` : s.kind === 'custom' ? `Custom field ${s.id ?? ''}` : (FIELD_CHOICES.find((f) => f.kind === s.kind)?.label ?? s.kind);

const text = (v: unknown): string[] => {
  if (v === null || v === undefined) return [];
  if (Array.isArray(v)) return v.flatMap(text);
  if (typeof v === 'string') return v.trim() ? [v.trim()] : [];
  if (typeof v === 'number') return [String(v)];
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return text(o.name ?? o.value ?? o.label ?? o.displayName);
  }
  return [];
};

export const humanize = (s: string) => s.replace(/[-_]+/g, ' ').trim();

/** The values of one field of one Jira work item (the JSON of the search answer, "fields" part). */
export function valuesOf(fields: Record<string, unknown>, spec: FieldSpec): string[] {
  const raw = fields[jiraFieldName(spec)];
  const all = text(raw);
  if (spec.kind === 'label') {
    const p = spec.prefix ?? '';
    return all.filter((l) => l.startsWith(p)).map((l) => humanize(l.slice(p.length))).filter(Boolean);
  }
  return all;
}

export function toTicket(issue: { key: string; fields: Record<string, unknown> }, rowSpec: FieldSpec, colSpec: FieldSpec): Ticket {
  return { key: issue.key, rows: valuesOf(issue.fields, rowSpec), cols: valuesOf(issue.fields, colSpec) };
}

const quoted = (v: string) => `"${v.replace(/["\\]/g, '')}"`;
const clause = (spec: FieldSpec, value: string): string => {
  if (spec.kind === 'label') return `labels = ${quoted(`${spec.prefix ?? ''}${value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`)}`;
  const name = spec.kind === 'custom' ? `cf[${String(spec.id ?? '').replace(/\D/g, '')}]` : { affectsVersion: 'affectedVersion', fixVersion: 'fixVersion', component: 'component', issueType: 'issuetype', priority: 'priority' }[spec.kind];
  return `${name} = ${quoted(value)}`;
};
/** The search that finds the work items of one cell, for whatever two fields the team chose. */
export interface CellSearch {
  /** only tickets made in the counted window */
  windowDays?: number;
  /** the labels, as written on the work items, that were counted as this row or column */
  rowLabels?: string[];
  colLabels?: string[];
  /** the work item types that were counted */
  types?: string[];
}
const part = (spec: FieldSpec, value: string, labels?: string[]) => (spec.kind === 'label' && labels?.length ? `labels in (${labels.slice(0, 20).map(quoted).join(', ')})` : clause(spec, value));
export const cellJql = (projectKey: string, rowSpec: FieldSpec, row: string, colSpec: FieldSpec, col: string, o: CellSearch = {}): string =>
  `project = "${projectKey.replace(/[^A-Za-z0-9_]/g, '')}" AND ${part(rowSpec, row, o.rowLabels)} AND ${part(colSpec, col, o.colLabels)}${o.types?.length ? ` AND issuetype in (${o.types.slice(0, 30).map(quoted).join(', ')})` : ''}${o.windowDays ? ` AND created >= -${Math.floor(o.windowDays)}d` : ''}`;

/** For a label field: which labels as written were counted under each name. */
export function rawValues(issues: { fields: Record<string, unknown> }[], spec: FieldSpec): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (spec.kind !== 'label') return out;
  const prefix = spec.prefix ?? '';
  for (const i of issues) {
    for (const label of text(i.fields.labels)) {
      if (!label.startsWith(prefix)) continue;
      const name = humanize(label.slice(prefix.length));
      if (name && !(out[name] ??= []).includes(label)) out[name].push(label);
    }
  }
  return out;
}

/** What one value of a field is called, and several of them, for the words on screen. */
export function fieldWords(s: FieldSpec): { one: string; many: string } {
  if (s.kind === 'fixVersion' || s.kind === 'affectsVersion') return { one: 'release', many: 'releases' };
  if (s.kind === 'component') return { one: 'component', many: 'components' };
  if (s.kind === 'issueType') return { one: 'work item type', many: 'work item types' };
  if (s.kind === 'priority') return { one: 'priority', many: 'priorities' };
  if (s.kind === 'label') return s.prefix === 'kind-' ? { one: 'kind of problem', many: 'kinds of problem' } : { one: 'label', many: 'labels' };
  return { one: 'value', many: 'values' };
}
