// The keeper reads which rule chose the person who comes in. Nobody else does.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkRoute, sampleCast, whyThem } from '@cg/engine-step-out';

const names = { dana: 'Dana', omar: 'Omar', lena: 'Lena' };
const route = (added: any[]) => ({ added }) as any;
const file = (f: string) => readFileSync(`apps/step-out/${f}`, 'utf8').split(String.fromCharCode(13)).join('');

describe('why that person', () => {
  it('says which rule in the order chose them', () => {
    expect(whyThem(route([{ for: 'dana', deputy: 'omar', via: 'named' }]), names)).toBe("Omar is Dana's named deputy.");
    expect(whyThem(route([{ for: 'dana', deputy: 'omar', via: 'group' }]), names)).toBe("Omar is in Dana's team and has no interest here. No named deputy could.");
    expect(whyThem(route([{ for: 'dana', deputy: 'lena', via: 'keeper' }]), names)).toBe('Lena keeps the register: the last in line, when no deputy or team member can.');
  });
  it('names each of several', () => {
    expect(whyThem(route([{ for: 'dana', deputy: 'omar', via: 'named' }, { for: 'lena', deputy: 'dana', via: 'named' }]), names)).toBe("Omar is Dana's named deputy. Dana is Lena's named deputy.");
  });
  it('says nothing when nobody comes in', () => expect(whyThem(route([]), names)).toBe(''));
  it('the sample firm has an answer for its first request', () => {
    const c = sampleCast();
    const q = c.requests[0];
    const r = checkRoute({ counterparty: q.counterparty, day: c.today, approvers: q.approvers, needed: q.needed, decls: c.declarations, rules: c.rules, deputies: c.deputies, groupMembers: q.groupMembers, keepers: c.keepers, names: c.names });
    expect(whyThem(r, c.names)).toContain('Omar');
  });
  it('is shown to the keeper only', () => {
    expect(file('src/panel.ts')).toContain('why: whyThem(r, allNames)');
    expect(file('src/panel.ts').match(/whyThem\(/g)).toHaveLength(1);
    expect(file('static/ui/src/Panel.tsx')).toContain('v.why');
  });
});
