import { describe, it, expect } from 'vitest';
import { readLogger } from '../src/index';

describe('a file that only lacks its unit still passes on its column guess', () => {
  it('keeps date and time in one column and picks the first probe', () => {
    const text = ['Stamp;Probe 1;Probe 2', '2026-04-01 08:00:00;5.0;21.0', '2026-04-02 08:00:00;5.1;21.1', '2026-04-03 08:00:00;5.2;21.2'].join('\n');
    const r = readLogger(text);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.needs).toBe('unit');
    expect(r.guess).toMatchObject({ date: 0, temperature: 1 });
    expect(r.guess?.time ?? null).toBeNull();
    expect(readLogger(text, { mapping: { date: 0, time: null, temperature: 1 }, unit: 'C' }).ok).toBe(true);
  });
});
