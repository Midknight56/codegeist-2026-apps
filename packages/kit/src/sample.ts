import { plural } from './format';

export const SAMPLE_LABEL = 'cg-sample';
export const SAMPLE_PROPERTY = 'cg.sample';

export type SampleItemKind = 'issue' | 'page' | 'project' | 'version' | 'other';

export interface SampleLedger {
  app: string;
  items: { kind: SampleItemKind; id: string }[];
}

const KIND_ORDER: readonly SampleItemKind[] = [
  'version',
  'issue',
  'page',
  'project',
  'other',
];

const KIND_LABELS: Record<SampleItemKind, [string, string]> = {
  version: ['version', 'versions'],
  issue: ['work item', 'work items'],
  page: ['page', 'pages'],
  project: ['project', 'projects'],
  other: ['item', 'items'],
};

export function summarizeRemoval(
  ledger: SampleLedger,
  removed: string[],
  failed: string[],
): string {
  const kindById = new Map<string, SampleItemKind>();
  for (const item of ledger.items) {
    kindById.set(item.id, item.kind);
  }

  const counts = new Map<SampleItemKind, number>();
  const uniqueRemoved = new Set(removed);
  for (const id of uniqueRemoved) {
    const kind = kindById.get(id) ?? 'other';
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }

  const removedParts: string[] = [];
  for (const kind of KIND_ORDER) {
    const count = counts.get(kind) ?? 0;
    if (count > 0) {
      const [one, many] = KIND_LABELS[kind];
      removedParts.push(plural(count, one, many));
    }
  }

  const removedSentence =
    removedParts.length > 0
      ? `Removed ${removedParts.join(', ')}.`
      : 'Removed nothing.';

  const uniqueFailed = Array.from(new Set(failed));
  const failedSentence =
    uniqueFailed.length > 0 ? ` Could not remove: ${uniqueFailed.join(', ')}.` : '';

  return `${removedSentence}${failedSentence} Nothing else was touched.`;
}
