// A coding assistant that hands over a file is told, for each runtime, whether it may use it and who signed.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type Component, type Product } from '@cg/engine-support-clock';
import { checkAFile, type Deps } from '../server/rovo';
import { FileResult } from '../static/desk/src/App';

const release = (name: string, eolFrom: string, isLts = false) => ({ name, label: name, eolFrom, isEol: eolFrom <= '2026-12-15', isLts });
const products: Record<string, Product> = {
  nodejs: { name: 'nodejs', label: 'Node.js', releases: [release('24', '2028-04-30', true), release('22', '2027-04-30', true), release('20', '2026-04-30')] } as any,
  postgresql: { name: 'postgresql', label: 'PostgreSQL', releases: [release('18', '2030-11-14'), release('17', '2029-11-08'), release('15', '2027-11-11'), release('14', '2026-11-12'), release('13', '2025-11-13')] } as any,
};
const signed: Component = {
  id: 'u-1', name: 'billing service', product: 'nodejs', version: '20', matters: 'high',
  decision: { kind: 'exception', reason: 'The vendor ships the fix in March', approver: 'Dana Okafor', decidedAt: '2026-12-10', until: '2027-03-31' },
} as any;

const deps = (components: Component[]): Deps => ({
  components: async () => components,
  saveComponents: async () => {},
  settings: async () => DEFAULT_SETTINGS,
  index: async () => [],
  product: async (slug) => products[slug],
  today: () => '2026-12-15',
  newId: () => 'x',
  who: async () => ({ name: 'n', id: 'i', at: 'a' }),
});
const ask = async (components: Component[], text: string) => JSON.parse(await checkAFile(deps(components), { file: 'Dockerfile', text }));

describe('the answer for a runtime', () => {
  it('refuses one that is past support with no signature, and names what to use instead', async () => {
    const r = await ask([signed], 'FROM postgres:13');
    expect(r.found[0].answer).toBe('Do not use. Support ended 2025-11-13 and nobody has signed for it. Use 15 (supported until 2027-11-11).');
  });
  it('names who signed, for what and until when, and still steers new work away', async () => {
    const r = await ask([signed], 'FROM node:20-alpine');
    expect(r.found[0]).toMatchObject({ signedBy: 'Dana Okafor', signedFor: 'billing service', exceptionUntil: '2027-03-31' });
    expect(r.found[0].answer).toBe('Do not start anything new on it. Dana Okafor signed for billing service only, until 2027-03-31: "The vendor ships the fix in March". Use 22 (long-term support, supported until 2027-04-30).');
  });
  it('says when the release to use is long term support, and says nothing when the list does not', async () => {
    const r = await ask([], 'FROM node:20\nFROM postgres:13');
    expect(r.found[0].answer).toMatch(/Use 22 \(long-term support, supported until \d{4}-\d{2}-\d{2}\)\.$/);
    expect(r.found[1].answer).toMatch(/Use 15 \(supported until \d{4}-\d{2}-\d{2}\)\.$/);
  });
  it('names the nearest release that is still supported, not the newest', async () => {
    // 14 ended on 2026-11-12, before the day asked about, so the step up from 13 is 15; the newest, 18, is not the advice
    const r = await ask([], 'FROM postgres:13');
    expect(r.found[0].answer).toContain('Use 15 (supported until');
    expect(r.found[0].answer).not.toContain('Use 18');
  });
  it('says a supported one is fine, with its day', async () => {
    const r = await ask([], 'FROM node:24');
    expect(r.found[0].answer).toBe('Supported until 2028-04-30.');
  });
});

describe('the same answer on screen', () => {
  it('shows the approver and the refusal', async () => {
    const r = await ask([signed], 'FROM node:20-alpine\nFROM postgres:13');
    const out = renderToStaticMarkup(React.createElement(FileResult, { result: r }));
    expect(out).toContain('Dana Okafor signed for billing service only, until 31 Mar 2027');
    expect(out).toContain('Do not use. Support ended 13 Nov 2025 and nobody has signed for it. Use 15 (supported until 11 Nov 2027).');
  });
});
