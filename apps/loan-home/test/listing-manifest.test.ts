// The listing copy is free, so it works in one product: no Confluence scope. Its manifest is made from the judges' manifest.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { listingManifest } from '../../../tools/listing-manifest-bz.mjs';

const lines = (text: string) => text.split(/\r?\n/);
const judges = lines(readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8')).join('\n');
const id = 'ari:cloud:ecosystem::app/00000000-0000-0000-0000-000000000000';

describe('the manifest of the listing copy', () => {
  it('drops the Confluence and graph scopes and takes the copy id, and nothing else', () => {
    const out = listingManifest('loan-home', judges, id);
    expect(out).not.toMatch(/confluence/i);
    // the graph reads sit behind the hidden page buttons: a copy asks for no permission it never uses
    expect(out).not.toContain('read:graph:');
    expect(out).toContain(`  id: ${id}`);
    const gone = lines(judges).filter((l) => !lines(out).includes(l)).map((l) => l.trim()).filter((l) => !l.startsWith('id:'));
    expect(gone.length).toBeGreaterThan(0);
    for (const l of gone) expect(l).toMatch(/^- (\S*confluence\S*|read:graph:\S+)$/);
  });
});
