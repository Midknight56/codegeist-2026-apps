// Round 39: past the monthly fair use the server counts nothing. The page then counts the saved snapshot itself, with the
// same check code, and makes no server call to check or to opening.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { firstOpen, START } from '../static/page/src/start';

const fake = (open: unknown = null) => {
  const names: string[] = [];
  const call = async (name: string) => { names.push(name); return name === 'opening' ? { ok: true, read: 0, pairs: 0, checked: 0, open } : { ok: false, error: 'Monthly fair use reached. Counting resumes next month.' }; };
  return { names, call };
};

describe('round 39: past the fair use cap the page counts the snapshot itself', () => {
  it('shows "90 tickets. 3 missing. 0 in both queues." with the 3 keys, and calls neither check nor opening', async () => {
    const f = fake();
    const r = await firstOpen(f.call as never, false);
    expect(f.names).not.toContain('check');
    expect(f.names).not.toContain('opening');
    expect(f.names).toHaveLength(0);
    expect(r.input).toEqual(START);
    expect(r.answer!.headline).toBe('90 tickets. 3 missing. 0 in both queues.');
    expect(r.answer!.missing).toEqual(['XWIKI-22484', 'XWIKI-22627', 'XWIKI-22649']);
    expect(r.answer!.scopeLabel).toBe('XWiki 16.10.0: its 90 fixed tickets, as public on 11 Feb 2025');
  });
  it('under the cap it asks the server for the opening, and leaves the count to the server', async () => {
    const f = fake();
    const r = await firstOpen(f.call as never, true);
    expect(f.names).toEqual(['opening']);
    expect(r.answer).toBeNull();
    expect(r.run).toEqual(START);
  });
  it('the check code for the snapshot loads only past the cap (a separate file, not in the first bundle)', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'static/page/src/start.ts'), 'utf8');
    expect(src).toMatch(/await import\('\.\.\/\.\.\/\.\.\/server\/core'\)/);
    expect(src).not.toMatch(/^import [^\n]*server\/core/m);
  });
});
