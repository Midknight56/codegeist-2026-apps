// The wake comment in Jira: the stops and their dates as a short list, the install command as code.
import { describe, expect, it } from 'vitest';
import { adf } from '../server/adf';

const text = [
  'The fix this work item waits for can be installed now.',
  '\u2022 Reported 2 Oct 2026',
  '\u2022 Fixed 3 Oct 2026 (pull request 2459)',
  '\u2022 Released v2.14.2 on 29 Oct 2026',
  'Install: pip install pydantic==2.14.2',
  'From: https://github.com/pydantic/pydantic/issues/1',
].join('\n');

describe('the wake comment as Jira rich text', () => {
  it('the dates are one list of 3 items, between the first line and the install line', () => {
    const d = adf(text, null);
    expect(d.content.map((b: any) => b.type)).toEqual(['paragraph', 'bulletList', 'paragraph', 'paragraph']);
    expect(d.content[1].content.map((li: any) => li.content[0].content[0].text)).toEqual(['Reported 2 Oct 2026', 'Fixed 3 Oct 2026 (pull request 2459)', 'Released v2.14.2 on 29 Oct 2026']);
  });
  it('the install command is code, so it copies whole', () => {
    expect(adf(text, null).content[2].content[1]).toEqual({ type: 'text', text: 'pip install pydantic==2.14.2', marks: [{ type: 'code' }] });
  });
  it('the mention leads the first line, and a link stays a link', () => {
    const d = adf(text, 'acc-1');
    expect(d.content[0].content[0]).toEqual({ type: 'mention', attrs: { id: 'acc-1' } });
    expect(d.content[3].content[1].marks[0].attrs.href).toBe('https://github.com/pydantic/pydantic/issues/1');
  });
});
