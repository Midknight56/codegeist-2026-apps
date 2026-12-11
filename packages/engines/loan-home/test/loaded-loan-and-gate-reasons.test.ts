// The loaded loan waits for its work items, and a gate is not passed with a shrug.
import { describe, expect, it } from 'vitest';
import { buildSample, moveTo } from '../src';

describe('the loaded loan', () => {
  it('waits for follow up work items from the start', () => {
    expect(buildSample().config.waitForItems).toBe(true);
  });
});

describe('passing a gate needs a reason somebody can read later', () => {
  const { loan, config } = buildSample();
  const pass = (reason: string) => moveTo(loan, 'closed', { ...config, overriders: ['Dana Lee'] }, '2026-12-08', { by: 'Dana Lee', reason });
  for (const reason of ['ok', 'because', 'ok ok']) {
    it(`refuses "${reason}"`, () => {
      const r = pass(reason);
      expect(r.ok).toBe(false);
      expect(!r.ok && r.title).toBe('An override needs a written reason: say why in a few words.');
    });
  }
  it('takes a short sentence', () => {
    expect(pass('Conservator back Monday').ok).toBe(true);
  });
});
