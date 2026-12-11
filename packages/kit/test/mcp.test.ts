import { describe, expect, it } from 'vitest';
import { rovoOff, toolResult } from '../src/mcp';

describe('mcp', () => {
  it('formats toolResult as JSON text with fields, sources, and optional appLink', () => {
    const raw = toolResult(
      { count: 12, status: 'ready' },
      [{ label: 'Jira issues', url: 'https://example.atlassian.net/issues' }],
      'https://example.atlassian.net/app',
    );

    expect(JSON.parse(raw)).toEqual({
      count: 12,
      status: 'ready',
      sources: [{ label: 'Jira issues', url: 'https://example.atlassian.net/issues' }],
      appLink: 'https://example.atlassian.net/app',
    });

    const withoutLink = toolResult({ ok: true }, [{ label: 'Local ledger' }]);
    const parsed = JSON.parse(withoutLink) as Record<string, unknown>;
    expect(parsed).toEqual({
      ok: true,
      sources: [{ label: 'Local ledger' }],
    });
    expect('appLink' in parsed).toBe(false);
  });

  it('returns the exact rovoOff message', () => {
    expect(rovoOff()).toBe('Rovo is off on this site. Every screen still works.');
  });
});
