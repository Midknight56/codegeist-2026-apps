// Rule 87: a gallery title says what its picture shows. Gallery 07 is the gadget of the starter project on 9 Dec 2026:
// nothing arrived that week, 2 fixes arrived earlier and are ready to install, 2 work items still wait.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = readFileSync(resolve(__dirname, '../scripts/gallery-shots.mjs'), 'utf8');
const titleOf = (file: string) => src.match(new RegExp(`shot\\('${file.replace(/\./g, '\\.')}', '([^']*)'`))?.[1] ?? '';

describe('rule 87: gallery titles match their pictures', () => {
  it('gallery 07 names what the gadget shows, not "every fix that arrived"', () => {
    const t = titleOf('07-the-gadget.png');
    expect(t).not.toMatch(/Every fix that arrived/);
    expect(t).toBe('The gadget: 2 fixes ready to install, 2 still waiting');
  });
});

// Rule 88: gallery 10 shows a wrong issue number in a public project, so its words are the server's "not found" message.
describe('rule 88: gallery 10 shows "not found" for a wrong number', () => {
  it('the picture is named for a wrong number and its caption quotes the not found message', () => {
    const line = src.split(/\r?\n/).find((l) => l.includes("shot('10-")) ?? '';
    expect(line).toContain("shot('10-a-wrong-number-is-refused.png'");
    expect(line).toContain('Not tracked. Not found: pydantic/pydantic has no issue or pull request 99999999. Check the number.');
    // the private link message may follow, as the other case, but the panel's words come first
    expect(line.indexOf('Not found:')).toBeLessThan(line.indexOf('Only public links') < 0 ? Infinity : line.indexOf('Only public links'));
  });
});
