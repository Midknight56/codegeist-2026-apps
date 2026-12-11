// A message the person changed is read by the same code as the assistant.
import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@forge/bridge', () => ({ invoke: async () => ({}), router: {}, view: {}, rovo: { isEnabled: async () => false } }));

import { MessageWarning } from '../static/ui/src/Panel';
import { buildMessage } from '@cg/engine-in-good-order';

const report: any = { files: [{ name: 'contract.pdf', failures: [], verdict: 'fail' }], unsorted: [], notTested: 0, slots: [{ slotId: 'a', slotName: 'Signed contract', required: true, status: 'fail', file: 'contract.pdf', reasons: ['Locked with a password'], failures: [{ id: 'T2', status: 'fail', reason: 'Locked with a password' }] }] };
const draw = (text: string) => renderToStaticMarkup(React.createElement(MessageWarning, { text, report }));

describe('a message the person changed is read by the same code', () => {
  it('says what the checks would not say', () => {
    const html = draw('Everything looks fine, thank you!');
    expect(html).toContain('The checks would not say this');
    expect(html).toContain('It says the documents are fine');
    expect(html).toContain('contract.pdf');
  });
  it('is quiet for the message the code built', () => expect(draw(buildMessage(report)!)).toBe(''));
  it('is quiet for a kind rewording', () => expect(draw('Hello Jo, please send contract.pdf again: it is locked with a password.')).toBe(''));
  it('is quiet while the box is empty', () => expect(draw('  ')).toBe(''));
});
