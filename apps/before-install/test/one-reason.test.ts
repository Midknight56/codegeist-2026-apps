// An update with nothing new takes one reason, not one for each old line. The record still holds a reason for every finding.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Diff } from '../static/desk/src/App';
import { emptyState, forOld } from '../static/desk/src/model';
import { data } from '../server/rovo';

const none = () => {};
const finding = (n: number, isNew: boolean) => ({ id: `X1|a.js|${n}`, rule: 'X1', severity: 'finding', file: 'a.js', line: n, text: `exec(${n})`, isNew, atInstall: false });
const check = (findings: any[], extra: object = {}) => ({ name: 'x', version: '1.0.1', previousVersion: '1.0.0', noPrevious: false, fingerprint: 'f', findings, counts: { found: findings.length, newFound: findings.filter((f) => f.isNew).length, info: 0 }, verdict: { level: 'look', words: 'w' }, line: 'l', notes: [], ...extra });
const draw = (c: any) => renderToStaticMarkup(React.createElement(Diff, { check: c, state: { ...emptyState(), canApprove: true }, setError: none, refresh: none as any, setCheck: none, onCheck: none }));

describe('one reason for the lines that were there before', () => {
  it('goes to each old line that has none, and to no new one', () => {
    const c = check([finding(1, false), finding(2, false), finding(3, true)]);
    expect(forOld(c as any, { 'X1|a.js|1': 'kept' }, 'same as before')).toEqual({ 'X1|a.js|1': 'kept', 'X1|a.js|2': 'same as before' });
  });
  it('with nothing new, is one box and one button, and the single boxes are folded', () => {
    const out = draw(check([finding(1, false), finding(2, false), finding(3, false)]));
    expect(out).toContain('One reason for all 3 lines');
    expect(out).toContain('>Approve 1.0.1, nothing new<');
    expect(out).toContain('<summary>Give each line its own reason instead</summary>');
    expect(out.match(/class="primary"/g)).toHaveLength(1);
  });
  it('with something new, fills the old lines and still asks for the new', () => {
    const out = draw(check([finding(1, false), finding(2, false), finding(3, true)]));
    expect(out).toContain('One reason for the 2 lines that were there before');
    expect(out).toContain('>Fill them in<');
    expect(out).not.toContain('nothing new<');
  });
  it('is not offered for a first version, where every line is new', () => {
    expect(draw(check([finding(1, true), finding(2, true)], { previousVersion: undefined, noPrevious: true }))).not.toContain('One reason for');
  });
});

describe('what the agent is given', () => {
  it('names no line for a finding that has none', () => {
    const d = data({ ...finding(0, true), id: 'M1|(registry record)|0', rule: 'M1', file: '(registry record)' } as any);
    expect(d.file).toBe('registry record');
    expect('line' in d).toBe(false);
    expect(data(finding(4, true) as any)).toMatchObject({ line: 4 });
  });
});
