// The list of turned down texts says what was asked, not who asked. The save action can be called by the agent or by another caller,
// so a screen that names the agent would claim more than the record holds.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const outputs = readFileSync(new URL('../static/ui/src/Outputs.tsx', import.meta.url), 'utf8');

describe('the words beside a turned down text', () => {
  it('say "Asked to save", with the time and the text', () => {
    expect(outputs).toContain('UTC. Asked to save: "{x.text}"');
    expect(outputs).not.toContain('The agent tried to save');
  });
});
