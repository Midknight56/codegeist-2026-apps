// The guide's five steps must end at CLEAR on any day a judge walks them, not only on the day they were written.
import { describe, expect, it } from 'vitest';
import { computeRoll, gate, reconcileBuild, SAMPLE_SPAN } from '../src';
import { buildSample } from '../src/sample';

function afterTheSteps() {
  const { record, builds } = buildSample();
  const missing = computeRoll(record, SAMPLE_SPAN).missing.map((m) => m.id);
  // step 2 "Add all 7", step 3 "Use the file list of build 0.42"
  const added = { ...record, people: record.people.map((p) => (missing.includes(p.id) ? { ...p, listed: true } : p)) };
  const next = reconcileBuild(added, builds[1]);
  return { record: next, build: builds[1], missing: missing.length };
}

describe('the five steps end at CLEAR on a late day too', () => {
  for (const day of ['2026-12-09', '2026-12-22', '2027-01-15', '2027-02-11', '2027-02-12', '2027-06-30']) {
    it(`CLEAR on ${day}`, () => {
      const s = afterTheSteps();
      expect(s.missing).toBe(7);
      const r = gate(s.record, s.build, day, SAMPLE_SPAN);
      expect(r.reasons.map((x) => `${x.level}:${x.code}`)).toEqual([]);
      expect(r.state).toBe('green');
    });
  }
});
