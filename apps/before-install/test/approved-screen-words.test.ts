// The Approved screen shows a plain badge for the bytes and a rule's name beside each reason, not a cut hash and a code.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const app = fs.readFileSync(path.join(__dirname, '../static/desk/src/App.tsx'), 'utf8');

describe('the Approved screen', () => {
  it('says "matches published bytes" instead of a cut hash, with the whole hash one hover away', () => {
    expect(app).toContain('matches published bytes');
    expect(app).toContain('title={a.fingerprint}');
    expect(app).not.toContain("(a.fingerprint ?? '').slice(0, 22)");
  });
  it('names the rule beside each reason, not only its code', () => {
    expect(app).toContain('<strong>{ruleLabel(id.split(\'|\')[0])}: </strong>');
  });
});
