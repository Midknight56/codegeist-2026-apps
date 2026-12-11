import { describe, expect, it } from 'vitest';
import {
  SAMPLE_LABEL,
  SAMPLE_PROPERTY,
  summarizeRemoval,
  type SampleLedger,
} from '../src/sample';

describe('sample', () => {
  it('exports the expected label and property constants', () => {
    expect(SAMPLE_LABEL).toBe('cg-sample');
    expect(SAMPLE_PROPERTY).toBe('cg.sample');
  });

  it('summarizes removed items by kind with plural rules', () => {
    const issues = Array.from({ length: 31 }, (_, i) => ({
      kind: 'issue' as const,
      id: `FP-${i + 1}`,
    }));
    const ledger: SampleLedger = {
      app: 'first-pass',
      items: [
        { kind: 'version', id: 'v1' },
        { kind: 'version', id: 'v2' },
        ...issues,
        { kind: 'page', id: 'p1' },
      ],
    };

    const allIds = ledger.items.map((item) => item.id);
    expect(summarizeRemoval(ledger, allIds, [])).toBe(
      'Removed 2 versions, 31 work items, 1 page. Nothing else was touched.',
    );
  });

  it('handles singular counts and named failures', () => {
    const ledger: SampleLedger = {
      app: 'fair-count',
      items: [
        { kind: 'issue', id: 'FC-1' },
        { kind: 'project', id: 'PROJ-1' },
        { kind: 'other', id: 'misc-1' },
      ],
    };

    expect(summarizeRemoval(ledger, ['FC-1', 'FC-1'], ['PROJ-1', 'misc-1'])).toBe(
      'Removed 1 work item. Could not remove: PROJ-1, misc-1. Nothing else was touched.',
    );
  });

  it('handles zero removed items', () => {
    const ledger: SampleLedger = { app: 'step-out', items: [] };
    expect(summarizeRemoval(ledger, [], [])).toBe(
      'Removed nothing. Nothing else was touched.',
    );
    expect(summarizeRemoval(ledger, [], ['SO-9'])).toBe(
      'Removed nothing. Could not remove: SO-9. Nothing else was touched.',
    );
  });
});
