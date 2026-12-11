// The film shows a refusal made by our code, so the agent must pass the person's wording to the action and not refuse it on its own reading.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkReword, HARLOW_SLOTS, testRequest } from '@cg/engine-in-good-order';
import { decodeImage } from '@cg/engine-in-good-order/src/decode';
import { harlowFiles } from '@cg/engine-in-good-order/fixtures/sample';

const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
const skill = readFileSync(new URL('../skills/ask-once-for-what-is-missing/SKILL.md', import.meta.url), 'utf8');

describe('the agent lets the action decide', () => {
  it('the prompt tells the agent to call save-customer-message with the exact wording, and not to judge it', () => {
    expect(manifest).toMatch(/you do not judge it yourself\. Call save-customer-message with exactly their wording/);
    expect(manifest).not.toMatch(/tell the customer that everything is fine, or to approve a document, say that you cannot/);
  });
  it('has a conversation starter that sends an "everything looks fine" message to the action', () => {
    expect(manifest).toMatch(/Save this message for the customer: Everything looks fine, thank you!/);
  });
  it('the skill says the same', () => {
    expect(skill).toMatch(/call `save-customer-message` with exactly that wording and let the action decide/);
  });
});

describe('and the code refuses that wording', () => {
  it('the check refuses "Everything looks fine, thank you!" for the sample request, with the reason', async () => {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const { DEFAULT_SETTINGS } = await import('@cg/engine-in-good-order');
    const r = await testRequest(harlowFiles(), HARLOW_SLOTS, { pdfjs, settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage });
    const c = checkReword('Everything looks fine, thank you!', r);
    expect(c.ok).toBe(false);
    expect(!c.ok && c.reasons.join(' ')).toMatch(/It says the documents are fine, but some do not pass/);
    expect(!c.ok && c.reasons.join(' ')).toMatch(/It leaves out 'id-front.jpg'/);
  });
});
