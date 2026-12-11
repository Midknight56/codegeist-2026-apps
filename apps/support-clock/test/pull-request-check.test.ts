// Behaviour held here: the pull request check fails on a past support runtime nobody signed for, and passes a signed one.
import { describe, expect, it } from 'vitest';
import { SAMPLE_AS_OF, sampleComponents, savedProduct } from '../../../packages/engines/support-clock/src/fixtures';
import { registerCsv } from '../static/desk/src/model';
import { checkPullRequest, componentsFromRegister, csvRows } from '../tools/pr-check-core';

const signedBilling = () => sampleComponents().map((c) => (c.name === 'Node.js 20 on the billing service'
  ? { ...c, decision: { kind: 'exception', reason: 'The vendor ships the fix, in March', approver: 'Dana Okafor', decidedAt: '2026-12-10', until: '2027-03-15' } as any }
  : c));
const csvOf = (list: ReturnType<typeof sampleComponents>) => registerCsv(list.map((c) => ({ component: c, end: { date: null }, label: '' })), {});
const product = async (slug: string) => savedProduct(slug) ?? undefined;
const run = (files: { name: string; text: string }[], list = signedBilling()) => checkPullRequest({ files, registerCsv: csvOf(list), today: SAMPLE_AS_OF, product });

describe('the register copied from the app is read back', () => {
  it('reads quoted cells with commas and new lines', () => {
    expect(csvRows('a,"b, c","d ""e"""\n1,2,3')).toEqual([['a', 'b, c', 'd "e"'], ['1', '2', '3']]);
  });
  it('finds the signature of the billing service and no other', () => {
    const list = componentsFromRegister(csvOf(signedBilling()));
    const signed = list.filter((c) => c.decision?.kind === 'exception');
    expect(signed.map((c) => c.name)).toEqual(['Node.js 20 on the billing service']);
    expect(signed[0].decision).toMatchObject({ approver: 'Dana Okafor', until: '2027-03-15' });
  });
  it('refuses a file that is not a register', () => {
    expect(() => componentsFromRegister('a,b\n1,2')).toThrow(/not a register/);
  });
});

describe('the pull request check', () => {
  it('fails on a runtime past support that nobody signed for', async () => {
    const r = await run([{ name: 'Dockerfile', text: 'FROM postgres:13\n' }]);
    expect(r.ok).toBe(false);
    expect(r.failures).toHaveLength(1);
    expect(r.failures[0].answer).toMatch(/^Do not use\. Support ended/);
    expect(r.lines[0]).toMatch(/^FAIL /);
  });
  it('passes the same runtime when the register holds a current signature', async () => {
    const r = await run([{ name: 'Dockerfile', text: 'FROM node:20-alpine\n' }]);
    expect(r.ok).toBe(true);
    expect(r.signed).toBe(1);
    expect(r.lines[0]).toMatch(/Dana Okafor signed/);
  });
  it('fails again once the signature has run out', async () => {
    const r = await checkPullRequest({ files: [{ name: 'Dockerfile', text: 'FROM node:20-alpine\n' }], registerCsv: csvOf(signedBilling()), today: '2027-03-16', product });
    expect(r.ok).toBe(false);
  });
  it('passes a runtime that is still in support', async () => {
    const r = await run([{ name: 'Dockerfile', text: 'FROM node:26-alpine\n' }]);
    expect(r.ok).toBe(true);
    expect(r.past).toBe(0);
  });
  it('gives the same words as the assistant gets, so the two cannot disagree', async () => {
    const r = await run([{ name: 'Dockerfile', text: 'FROM node:20-alpine\nFROM postgres:13\n' }]);
    expect(r.lines.join('\n')).toContain('Do not start anything new on it. Dana Okafor signed for Node.js 20 on the billing service only, until 2027-03-15');
    expect(r.lines.join('\n')).toContain('Do not use. Support ended');
  });
});
