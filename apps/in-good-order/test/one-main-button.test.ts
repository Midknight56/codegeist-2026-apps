// One main button at a time on the request panel. It changes with the state: Check now, then Send as a comment, then Documents complete.
// The other actions (Override, Add the workflow rule, Refresh, Reword) are quiet. A person sees one next step, not five equal ones.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const panel = readFileSync(new URL('../static/ui/src/Panel.tsx', import.meta.url), 'utf8');

describe('the request panel has one main button', () => {
  it('works the main step out from the state', () => {
    expect(panel).toContain("const mainNext: 'check' | 'send' | 'done' | 'none' = !r || state.stale ? 'check' : state.message && !sent && !state.sentAt ? 'send' : lockOk && !state.completed ? 'done' : 'none';");
  });
  it('Check now, Send as a comment and Documents complete are main only in their own step', () => {
    expect(panel).toContain("className={mainNext === 'check' ? 'primary' : ''}");
    expect(panel).toContain("className={mainNext === 'send' ? 'primary' : ''}");
    expect(panel).toContain("${mainNext === 'done' ? 'primary' : ''}");
  });
  it('no button of the panel is main all the time (the only fixed one is the override form, which is open on request)', () => {
    const fixed = panel.match(/className="primary"/g) ?? [];
    expect(fixed.length).toBeLessThanOrEqual(2);
  });
});
