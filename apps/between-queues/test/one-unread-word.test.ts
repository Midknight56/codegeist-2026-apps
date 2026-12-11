// Round 39: one wording for a run that could not read every ticket. The Check page said "Not counted to the end." while
// a saved check's run (runRecord, the daily watch and the Rovo action) said "Not run to the end.".
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { watchOf, UNREAD, isUnreadLine } from '../server/core';

const core = fs.readFileSync(path.join(__dirname, '..', 'server', 'core.ts'), 'utf8');

describe('round 39: one wording for a run that could not read every ticket', () => {
  it('is "Not counted to the end", the words the Check page shows', () => {
    expect(UNREAD).toBe('Not counted to the end');
    expect(core).not.toContain('`Not run to the end. ');
    expect(core).toContain('line: `${UNREAD}. ${a.line}`');
  });
  it('the daily watch treats the new line as unread, and an old stored line too', () => {
    const rec = { cases: [{ key: 'BQ-1', was: 'neither' as const, expect: 'second' as const }], watch: undefined };
    for (const line of ['Not counted to the end. A saved filter of this check is gone.', 'Not run to the end. A saved filter of this check is gone.']) {
      expect(isUnreadLine(line)).toBe(true);
      const w = watchOf({ answer: {} as never, pass: false, line, failing: [] }, rec as never);
      expect(w.pass).toBeNull();
    }
    expect(isUnreadLine('Failed. 1 of 1 remembered tickets are in the wrong place: BQ-1.')).toBe(false);
  });
});
