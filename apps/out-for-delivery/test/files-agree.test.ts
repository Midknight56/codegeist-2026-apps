// Rule 64: the judge files agree with each other and with what the pictures and records show.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '../../..');
const read = (f: string) => readFileSync(resolve(root, f), 'utf8');
const sub = (f: string) => read(`docs/submission/out-for-delivery/${f}`);
const d = sub('devpost.md');

describe('rule 64: the files agree', () => {
  it('the line under the first picture says what still 00 shows: the pydantic wake on the production install', () => {
    const blocks = d.split('\n\n').map((x) => x.trim());
    const line = blocks[blocks.findIndex((x) => x.includes('stills/00-')) + 1];
    expect(line).toMatch(/pydantic/);
    expect(line).toMatch(/production/);
    expect(line).not.toMatch(/yt-dlp|development site/);
    expect(sub('SOURCES.md')).toMatch(/stills\/00-the-wake-on-a-work-item-in-jira\.png`\) \| Live capture of Jira's own work item screen for OFDS-1 in the starter project on the production install/);
  });
  it('the lock claim says what was live (20 writes to real Forge storage, 1 won) and what was a stand-in (the 20-check unit test)', () => {
    expect(d).not.toMatch(/20 checks of one fix (ran )?at once,? 1 (woke|wins)/);
    expect(d).toMatch(/20 writes of one wake claim[^.]*real Forge storage[^.]*1 won/);
    expect(d).toMatch(/stand-in store/);
    expect(sub('records/lock-proof.txt')).toMatch(/"tries":20,"winners":1/);
  });
  it('PROOFS.md says its sections are records of their own day, and names what changed since', () => {
    const top = sub('PROOFS.md').split('\n## ')[0];
    expect(top).toMatch(/record of its own day/);
    expect(top).toMatch(/4 work items/);
    expect(top).toMatch(/Likely a long wait/);
  });
  it('help.md names every outside address in the manifest', () => {
    const hosts = [...read('apps/out-for-delivery/manifest.yml').matchAll(/- address: (\S+)/g)].map((m) => m[1]);
    expect(hosts.length).toBe(6);
    const install = sub('help.md').split('## Install')[1].split('\n## ')[0];
    for (const h of hosts) expect(install, h).toContain(`\`${h}\``);
  });
  it('the gadget caption says why filelock was on PyPI before its advisory', () => {
    expect(sub('gallery/CAPTIONS.md')).toMatch(/07-the-gadget\.png:[^\n]*13 days before the advisory/);
  });
});

// Two screen texts in JUDGES.md are built at run time, so a search of the code for the whole phrase does not find them
// (tools/blind/quotes-vs-screens.py lists them). These tests prove each one is what the app prints.
import { summarizeRemoval } from '@cg/kit';
describe('rule 64: screen texts the guide quotes that the app builds at run time', () => {
  it('Remove on the starter project of 4 work items prints "Removed 4 work items, 1 project. Nothing else was touched."', () => {
    const ledger = { items: [1, 2, 3, 4].map((i) => ({ kind: 'issue', id: `i${i}` })).concat({ kind: 'project', id: 'p' }) } as any;
    const msg = summarizeRemoval(ledger, ['i1', 'i2', 'i3', 'i4', 'p'], []);
    expect(msg).toBe('Removed 4 work items, 1 project. Nothing else was touched.');
    expect(sub('JUDGES-MORE.md')).toContain(`"${msg}"`);
  });
  it('the wake comment line "Install: pip install pydantic==2.14.2" is in a recorded live wake', () => {
    expect(sub('records/wake-on-ofds-4.txt')).toContain('Install: pip install pydantic==2.14.2');
    expect(sub('JUDGES-MORE.md')).toContain('"Install: pip install pydantic==2.14.2"');
  });
});
